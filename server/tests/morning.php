<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

use Ladut\DeviceStore;
use Ladut\MorningStore;
use Ladut\MorningScheduler;
use Ladut\MorningSummary;
use Minishlink\WebPush\VAPID;

function check(bool $value, string $message='Assertion failed'): void { if (!$value) throw new RuntimeException($message); }
$tests=0;
function test(string $name, Closure $run): void { global $tests; $run(); ++$tests; echo "PASS $name\n"; }
$dsn=getenv('LADUT_TEST_MYSQL_DSN') ?: 'sqlite::memory:';
if ($dsn!=='sqlite::memory:' && !preg_match('/(?:^|[;:])dbname=ladut_test(?:;|$)/D',$dsn)) throw new RuntimeException('Refusing non-test database');
$keys=VAPID::createVapidKeys();
function fixture(): array {
    global $dsn,$keys;
    $pdo=new PDO($dsn,getenv('LADUT_TEST_MYSQL_USER')?:null,getenv('LADUT_TEST_MYSQL_PASSWORD')?:null);
    $pdo->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
    foreach(['morning_deliveries','auth_limits','pairing_limits','pairing_codes','devices','accounts'] as $table) $pdo->exec("DROP TABLE IF EXISTS $table");
    foreach(['001_devices.sql','002_google_accounts.sql','003_morning_delivery.sql'] as $name) {
        $sql=file_get_contents(dirname(__DIR__).'/migrations/'.$name);
        if($dsn==='sqlite::memory:') $sql=str_replace(' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4','',$sql);
        $pdo->exec($sql);
    }
    $now=new DateTimeImmutable('2026-12-03T07:00:00+02:00');
    $preferences=['version'=>1,'morningTime'=>'07:00','trails'=>[
        ['trailId'=>'54009','notifications'=>['enabled'=>true,'morning'=>true,'maintenance'=>false,'condition'=>false]],
        ['trailId'=>'61852','notifications'=>['enabled'=>true,'morning'=>false,'maintenance'=>true,'condition'=>true]],
    ]];
    $store=new DeviceStore($pdo); $queue=new MorningStore($pdo);
    $device=$store->signIn(['sub'=>'test-google','email'=>'person@example.com'],$preferences,$now->getTimestamp()-86400);
    $subscription=['endpoint'=>'https://web.push.apple.com/test','keys'=>['p256dh'=>$keys['publicKey'],'auth'=>rtrim(strtr(base64_encode(random_bytes(16)),'+/','-_'),'=')]];
    $store->saveSubscription($device['id'],$subscription);
    $catalogue=['54009'=>['name'=>'Paloheinä'],'61852'=>['name'=>'Petikko']];
    $condition=['reportedAt'=>$now->modify('-1 hour')->format(DATE_ATOM),'expiresAt'=>null,'label'=>'Hyvä','value'=>'good','quality'=>'good'];
    $state=(object)['sent'=>[],'sourceCalls'=>0,'outcome'=>['success'=>true,'expired'=>false],'snapshot'=>['reports'=>[['id'=>'54009','condition'=>$condition,'maintenance'=>null,'notice'=>null]],'isFallback'=>false],'fetchHook'=>null,'sendHook'=>null];
    $scheduler=new MorningScheduler($queue,$catalogue,function() use($state) { ++$state->sourceCalls; if($state->fetchHook) ($state->fetchHook)(); if($state->snapshot===null) throw new RuntimeException('source down'); return $state->snapshot; },function($subscription,$payload) use($state) { $state->sent[]=[$subscription,$payload]; if($state->sendHook) ($state->sendHook)(); if($state->outcome===null) throw new RuntimeException('network timeout'); return $state->outcome; });
    return [$pdo,$store,$queue,$scheduler,$state,$device,$preferences,$now,$subscription,$catalogue];
}

test('no delivery or source fetch before Helsinki scheduled time',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $scheduler->run($now->modify('-1 second')); check($state->sent===[] && $state->sourceCalls===0);
});
test('first due run sends once; unchanged reports and changed time cannot duplicate today',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    check($scheduler->run($now)['sent']===1); $scheduler->run($now->modify('+1 minute'));
    $prefs['morningTime']='07:05'; $store->savePreferences($device['id'],$prefs); $scheduler->run($now->modify('+6 minutes'));
    check(count($state->sent)===1 && $state->sourceCalls===1);
    $scheduler->run($now->modify('+1 day +6 minutes')); check(count($state->sent)===2);
    $saved=$store->latestMorning($store->authenticate($device['token'],$now->getTimestamp())['account_id']);
    check($saved['date']==='2026-12-04' && count($saved['rows'])===1);
});
test('custom quiet hours do not delay the chosen morning summary or duplicate it',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $prefs['quietStart']='20:00'; $prefs['quietEnd']='10:00';
    $store->savePreferences($device['id'],$prefs);
    check($scheduler->run($now)['sent']===1);
    $scheduler->run($now->modify('+1 minute'));
    check(count($state->sent)===1);
});
test('one daily delivery per phone while preferences remain shared by account',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now,$subscription]=fixture();
    $other=$store->signIn(['sub'=>'test-google','email'=>'person@example.com'],$prefs,$now->getTimestamp()); $store->saveSubscription($other['id'],$subscription);
    $scheduler->run($now); check(count($state->sent)===2 && $state->sourceCalls===1);
    $scheduler->run($now->modify('+1 minute')); check(count($state->sent)===2);
});
test('paused trails, morning-off trails and unsubscribed phones do not send',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $prefs['trails'][0]['notifications']['enabled']=false; $store->savePreferences($device['id'],$prefs);
    $scheduler->run($now); check($state->sent===[]);
    $prefs['trails'][0]['notifications']['enabled']=true; $store->savePreferences($device['id'],$prefs); $store->saveSubscription($device['id'],null);
    $scheduler->run($now); check($state->sent===[]);
});
test('transient failures retry with backoff and eventually finish once',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $state->outcome=null; check($scheduler->run($now)['retry']===1);
    $scheduler->run($now->modify('+59 seconds')); check(count($state->sent)===1);
    $state->outcome=['success'=>true,'expired'=>false]; check($scheduler->run($now->modify('+60 seconds'))['sent']===1);
    $scheduler->run($now->modify('+5 minutes')); check(count($state->sent)===2);
    check($state->sent[0][1]['tag']===$state->sent[1][1]['tag']);
});
test('retries are bounded to five attempts',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture(); $state->outcome=['success'=>false,'expired'=>false];
    foreach([0,60,360,1260,4860,9000] as $seconds) $scheduler->run($now->modify("+$seconds seconds"));
    check(count($state->sent)===5 && $pdo->query('SELECT status FROM morning_deliveries')->fetchColumn()==='failed');
});
test('crashed sending lease is reclaimed without overlapping live attempts',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $row=$queue->devices($now->getTimestamp())[0]; $queue->enqueue($row,'2026-12-03',$now->getTimestamp()); $first=$queue->claim('2026-12-03',$now->getTimestamp());
    check($queue->claim('2026-12-03',$now->getTimestamp())===null);
    $scheduler->run($now->modify('+60 seconds')); check($state->sent===[]);
    $scheduler->run($now->modify('+121 seconds')); check(count($state->sent)===1);
    $queue->finish($first,'pending',$now->getTimestamp()+122); check($pdo->query('SELECT status FROM morning_deliveries')->fetchColumn()==='sent');
});
test('logout, opt-out and later schedule are rechecked before a retry',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture(); $state->outcome=['success'=>false,'expired'=>false]; $scheduler->run($now);
    $prefs['morningTime']='08:00'; $store->savePreferences($device['id'],$prefs);
    $scheduler->run($now->modify('+1 minute')); check(count($state->sent)===1);
    check((int)$pdo->query('SELECT attempts FROM morning_deliveries')->fetchColumn()===1);
    $prefs['trails'][0]['notifications']['morning']=false; $store->savePreferences($device['id'],$prefs);
    $scheduler->run($now->modify('+2 minutes')); check(count($state->sent)===1 && $pdo->query('SELECT status FROM morning_deliveries')->fetchColumn()==='cancelled');
});
test('logout while source fetch is running prevents sending',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $state->fetchHook=fn()=>$store->revoke($device['id']); $scheduler->run($now); check($state->sent===[]);
});
test('expired endpoints are removed conditionally without clearing replacements',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now,$subscription]=fixture();
    $state->outcome=['success'=>false,'expired'=>true];
    $replacement=[...$subscription,'endpoint'=>'https://web.push.apple.com/replacement'];
    $state->sendHook=fn()=>$store->saveSubscription($device['id'],$replacement);
    $scheduler->run($now); check($store->authenticate($device['token'],$now->getTimestamp())['subscription']===json_encode($replacement,JSON_THROW_ON_ERROR));
});
test('missing source still sends an honest daily unavailable summary',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture(); $state->snapshot=null;
    check($scheduler->run($now)['sent']===1); check(str_contains($state->sent[0][1]['body'],'haku ei onnistunut'));
});
test('old, expired, future and fallback reports remain explicitly qualified',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now,$sub,$catalogue]=fixture();
    foreach([['reportedAt'=>$now->modify('-49 hours')->format(DATE_ATOM)],['expiresAt'=>$now->format(DATE_ATOM)],['reportedAt'=>$now->modify('+6 minutes')->format(DATE_ATOM)]] as $change) {
        $snapshot=$state->snapshot; $snapshot['reports'][0]['condition']=[...$snapshot['reports'][0]['condition'],...$change];
        $summary=MorningSummary::build($prefs,$catalogue,$snapshot,$now); check(str_contains($summary['rows'][0]['condition'],'vanha tieto'));
    }
    $state->snapshot['isFallback']=true; $summary=MorningSummary::build($prefs,$catalogue,$state->snapshot,$now);
    check(str_contains(MorningSummary::payload($summary)['body'],'välimuisti'));
});
test('spring skipped time becomes due and autumn repeated time sends once',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $prefs['morningTime']='03:30'; $store->savePreferences($device['id'],$prefs);
    check(!MorningSummary::due($prefs,new DateTimeImmutable('2027-03-28T00:59:00Z')));
    check(MorningSummary::due($prefs,new DateTimeImmutable('2027-03-28T01:00:00Z')));
    $scheduler->run(new DateTimeImmutable('2026-10-25T00:30:00Z'));
    $scheduler->run(new DateTimeImmutable('2026-10-25T01:30:00Z'));
    check(count($state->sent)===1);
});
test('Helsinki local midnight expires old pending work instead of backfilling',function(): void {
    [$pdo,$store,$queue,$scheduler,$state,$device,$prefs,$now]=fixture();
    $row=$queue->devices($now->getTimestamp())[0]; $queue->enqueue($row,'2026-12-02',$now->getTimestamp()-86400);
    $scheduler->run(new DateTimeImmutable('2026-12-02T22:01:00Z'));
    check($state->sent===[] && $pdo->query('SELECT status FROM morning_deliveries')->fetchColumn()==='failed');
});
test('multiple trails appear as separate preview rows and overflow has an accurate count',function(): void {
    $summary=['date'=>'2026-12-03','unavailable'=>false,'isFallback'=>false,'rows'=>[
        ['name'=>'Hakunila','detail'=>'Hyvä · raportti 3.12.2026 06:00'],
        ['name'=>'Paloheinä','detail'=>'Tyydyttävä · raportti 3.12.2026 06:15'],
    ]];
    $payload=MorningSummary::payload($summary);
    check($payload['title']==='Ladut · Päivän latutilanne');
    check(str_contains($payload['body'],"Hakunila: Hyvä") && str_contains($payload['body'],"\nPaloheinä: Tyydyttävä"));
    check(!str_contains($payload['body'],'muuta latua'));
    $summary['rows']=array_fill(0,6,['name'=>'Latu','detail'=>'Hyvä']);
    $payload=MorningSummary::payload($summary);
    check(substr_count($payload['body'],'Latu: Hyvä')===4 && str_contains($payload['body'],'+2 muuta latua'));
});
test('long notifications remain bounded while full summary retains all trails',function(): void {
    $summary=['date'=>'2026-12-03','unavailable'=>false,'isFallback'=>false,'rows'=>array_fill(0,200,['name'=>str_repeat('ä',200),'detail'=>str_repeat('ö',250)])];
    $payload=MorningSummary::payload($summary); check(strlen($payload['body'])<1400 && mb_check_encoding($payload['body'],'UTF-8'));
    check(count($summary['rows'])===200 && str_contains($payload['body'],'198 muuta'));
});
test('private CLI lock prevents overlapping jobs and health reflects recent successful runs',function(): void {
    global $keys;
    $directory=sys_get_temp_dir().'/ladut-morning-cli-'.bin2hex(random_bytes(6));
    mkdir($directory,0700); mkdir($directory.'/storage',0700);
    // Use the real CLI with a private temporary server tree and no subscribed devices.
    foreach(['bootstrap.php','src','vendor','catalogue.json'] as $name) symlink(dirname(__DIR__).'/'.$name,$directory.'/'.$name);
    mkdir($directory.'/bin',0700); copy(dirname(__DIR__).'/bin/schedule.php',$directory.'/bin/schedule.php');
    $pdo=new PDO('sqlite:'.$directory.'/app.sqlite');
    foreach(['001_devices.sql','002_google_accounts.sql','003_morning_delivery.sql','004_change_alerts.sql'] as $name) $pdo->exec(str_replace(' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4','',file_get_contents(dirname(__DIR__).'/migrations/'.$name)));
    $config=['origin'=>'https://example.test','database'=>['dsn'=>'sqlite:'.$directory.'/app.sqlite'],'morningDeliveryEnabled'=>true,'changeDeliveryEnabled'=>true];
    file_put_contents($directory.'/config.local.php','<?php return '.var_export($config,true).';');
    file_put_contents($directory.'/storage/vapid.json',json_encode($keys));
    $run=function() use($directory): array {
        $process=proc_open([PHP_BINARY,$directory.'/bin/schedule.php'],[1=>['pipe','w'],2=>['pipe','w']],$pipes,null,[...$_ENV,'ANTIN_LADUT_CONFIG_FILE'=>$directory.'/config.local.php']);
        $out=stream_get_contents($pipes[1]); $error=stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]);
        return [proc_close($process),$out,$error];
    };
    try {
        $lock=fopen($directory.'/storage/scheduler.lock','c'); flock($lock,LOCK_EX|LOCK_NB);
        [$code,$out]=$run(); check($code===0 && str_contains($out,'already running'));
        check(!Ladut\DeviceRuntime::schedulerActive($directory,$config));
        flock($lock,LOCK_UN); fclose($lock);
        [$code,$out,$error]=$run(); check($code===0 && $error==='' && json_decode($out,true)['sent']===0);
        check(Ladut\DeviceRuntime::schedulerActive($directory,$config));
        check(Ladut\DeviceRuntime::schedulerActive($directory,$config,'changes'));
        check(isset(json_decode($out,true)['changes']['seeded']));
        check(!Ladut\DeviceRuntime::schedulerActive($directory,[...$config,'morningDeliveryEnabled'=>false]));
        file_put_contents($directory.'/storage/scheduler-status.json',json_encode(['lastRunAt'=>time()-601]));
        check(!Ladut\DeviceRuntime::schedulerActive($directory,$config));
    } finally {
        foreach(glob($directory.'/storage/*') as $file) unlink($file);
        foreach(['bootstrap.php','src','vendor','catalogue.json','config.local.php','app.sqlite','bin/schedule.php'] as $file) unlink($directory.'/'.$file);
        rmdir($directory.'/bin'); rmdir($directory.'/storage'); rmdir($directory);
    }
});
echo "$tests morning scheduler tests passed on ".($dsn==='sqlite::memory:'?'sqlite':'mysql')."\n";

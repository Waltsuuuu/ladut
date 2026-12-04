<?php

declare(strict_types=1);
require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';
use Ladut\{DeviceStore, MorningStore, MorningSummary, ChangeStore, ChangeScheduler, TrailChanges};
use Minishlink\WebPush\VAPID;
function check(bool $ok, string $message = 'Assertion failed'): void { if (!$ok) throw new RuntimeException($message); }
$tests = 0;
function test(string $name, Closure $run): void { global $tests; $run(); ++$tests; echo "PASS $name\n"; }
$dsn = getenv('LADUT_TEST_MYSQL_DSN') ?: 'sqlite::memory:';
if ($dsn !== 'sqlite::memory:' && !preg_match('/(?:^|[;:])dbname=ladut_test(?:;|$)/D', $dsn)) throw new RuntimeException('Refusing non-test database');
$keys = VAPID::createVapidKeys();
function fixture(): array {
    global $dsn, $keys;
    $pdo = new PDO($dsn, getenv('LADUT_TEST_MYSQL_USER') ?: null, getenv('LADUT_TEST_MYSQL_PASSWORD') ?: null);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    foreach (['change_deliveries','trail_change_state','morning_deliveries','auth_limits','pairing_limits','pairing_codes','devices','accounts'] as $table) $pdo->exec("DROP TABLE IF EXISTS $table");
    foreach (['001_devices.sql','002_google_accounts.sql','003_morning_delivery.sql','004_change_alerts.sql','005_schedule_timezones.sql'] as $file) {
        $sql = file_get_contents(dirname(__DIR__) . '/migrations/' . $file);
        if ($dsn === 'sqlite::memory:') $sql = str_replace(' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4', '', $sql);
        $pdo->exec($sql);
    }
    $now = new DateTimeImmutable('2026-12-03T10:00:00+02:00');
    $prefs = ['version'=>1,'morningTime'=>'07:00','trails'=>[['trailId'=>'54009','notifications'=>['enabled'=>true,'morning'=>true,'maintenance'=>true,'condition'=>true]]]];
    $devices = new DeviceStore($pdo); $phones = new MorningStore($pdo); $events = new ChangeStore($pdo);
    $device = $devices->signIn(['sub'=>'person','email'=>'person@example.com'], $prefs, $now->getTimestamp()-86400);
    $subscription = ['endpoint'=>'https://web.push.apple.com/test','keys'=>['p256dh'=>$keys['publicKey'],'auth'=>rtrim(strtr(base64_encode(random_bytes(16)),'+/','-_'),'=')]];
    $devices->saveSubscription($device['id'], $subscription);
    $condition = ['reportedAt'=>$now->modify('-1 hour')->format(DATE_ATOM),'expiresAt'=>null,'value'=>'good','quality'=>'good','label'=>'Hyvä'];
    $maintenance = [...$condition,'value'=>'maintenance_finished','quality'=>'unknown','label'=>'Huollettu'];
    $state = (object) ['snapshot'=>['reports'=>[['id'=>'54009','condition'=>$condition,'maintenance'=>$maintenance,'notice'=>null]],'isFallback'=>false], 'sent'=>[], 'outcome'=>['success'=>true,'expired'=>false], 'fetchHook'=>null, 'sendHook'=>null, 'fetches'=>0];
    $catalogue = ['54009'=>['name'=>'Paloheinä']];
    $send = function($sub,$payload,$ttl) use ($state) { $state->sent[]=[$sub,$payload,$ttl]; if ($state->sendHook) ($state->sendHook)(); if ($state->outcome === null) throw new RuntimeException('Push timeout'); return $state->outcome; };
    $scheduler = new ChangeScheduler($events,$phones,$catalogue,function() use ($state) { ++$state->fetches; if ($state->fetchHook) ($state->fetchHook)(); if ($state->snapshot === null) throw new RuntimeException('Source unavailable'); return $state->snapshot; },$send);
    return [$pdo,$devices,$phones,$events,$scheduler,$state,$device,$prefs,$now,$subscription,$catalogue,$send];
}
function change(object $state, DateTimeImmutable $now, string $kind = 'condition', string $value = 'satisfactory'): void {
    $state->snapshot['reports'][0][$kind] = [...$state->snapshot['reports'][0][$kind], 'reportedAt'=>$now->format(DATE_ATOM)];
    if ($kind === 'condition') $state->snapshot['reports'][0][$kind] = [...$state->snapshot['reports'][0][$kind], 'value'=>$value,'quality'=>$value,'label'=>$value === 'good' ? 'Hyvä' : ($value === 'unusable' ? 'Ei hiihtokunnossa' : 'Tyydyttävä')];
}

test('first run seeds a baseline without historical alerts; an actual condition change sends once',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now] = fixture();
    check($worker->run($now)['seeded']===2 && $state->sent===[]);
    change($state,$now); check($worker->run($now)['sent']===1);
    $worker->run($now->modify('+1 minute')); check(count($state->sent)===1);
    check($state->sent[0][1]['title']==='Ladut · Kunto muuttui');
});
test('same condition with a newer timestamp does not alert, but a new grooming timestamp does',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now);
    change($state,$now,'condition','good'); $worker->run($now); check($state->sent===[]);
    change($state,$now,'maintenance'); check($worker->run($now)['sent']===1);
    check($state->sent[0][1]['title']==='Ladut · Latu huollettu');
});
test('simultaneous condition and maintenance changes are combined into one notification',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now);
    change($state,$now); change($state,$now,'maintenance'); check($worker->run($now)['sent']===1);
    check(count($state->sent)===1 && str_contains($state->sent[0][1]['body'],'Kunto:') && str_contains($state->sent[0][1]['body'],'Huolto:'));
    check((int)$pdo->query("SELECT COUNT(*) FROM change_deliveries WHERE status='sent'")->fetchColumn()===2);
});
test('per-trail pause, individual kinds, and removal are respected',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture();
    $prefs['trails'][0]['notifications']['condition']=false; $devices->savePreferences($device['id'],$prefs); $worker->run($now);
    change($state,$now); $worker->run($now); check($state->sent===[]);
    $prefs['trails'][0]['notifications']['enabled']=false; $devices->savePreferences($device['id'],$prefs); change($state,$now,'maintenance'); $worker->run($now); check($state->sent===[]);
    check((int)$pdo->query('SELECT COUNT(*) FROM trail_change_state')->fetchColumn()===0);
    $prefs['trails'][0]['notifications']['enabled']=true; $devices->savePreferences($device['id'],$prefs); $worker->run($now); check($state->sent===[]);
});
test('new subscriptions and re-enabled kinds seed current state instead of backfilling',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub]=fixture(); $worker->run($now);
    $devices->saveSubscription($device['id'],null); $worker->run($now); change($state,$now);
    $devices->saveSubscription($device['id'],$sub); $worker->run($now); check($state->sent===[]);
});
test('stale, expired, future, missing and out-of-order reports cannot create false alerts',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now);
    change($state,$now->modify('-2 hours')); $worker->run($now); check($state->sent===[]);
    change($state,$now->modify('+1 day')); $worker->run($now); check($state->sent===[]);
    change($state,$now); $state->snapshot['reports'][0]['condition']['expiresAt']=$now->format(DATE_ATOM); $worker->run($now); check($state->sent===[]);
    $state->snapshot['reports'][0]['condition']=null; $worker->run($now); check($state->sent===[]);
});
test('source fallback and failure do not change the baseline or send events',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now); change($state,$now);
    $state->snapshot['isFallback']=true; $worker->run($now); check($state->sent===[]);
    $state->snapshot['isFallback']=false; check($worker->run($now)['sent']===1);
    $state->snapshot=null; $worker->run($now); check(count($state->sent)===1);
});
test('quiet hours defer to 07:00 Helsinki and supersede older pending changes',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $now=new DateTimeImmutable('2026-12-03T21:59:00+02:00'); $worker->run($now);
    $night=$now->modify('+1 minute'); change($state,$night); $worker->run($night); check($state->sent===[]);
    change($state,$night->modify('+1 hour'),'condition','unusable'); $worker->run($night->modify('+1 hour'));
    $worker->run(new DateTimeImmutable('2026-12-04T06:59:00+02:00')); check($state->sent===[]);
    check($worker->run(new DateTimeImmutable('2026-12-04T07:00:00+02:00'))['sent']===1);
    check(str_contains($state->sent[0][1]['body'],'Ei hiihtokunnossa'));
});
test('overnight unchanged condition refresh retains the pending real change',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now);
    $night=new DateTimeImmutable('2026-12-03T22:00:00+02:00'); change($state,$night); $worker->run($night);
    change($state,$night->modify('+1 hour')); $worker->run($night->modify('+1 hour'));
    $worker->run(new DateTimeImmutable('2026-12-04T07:00:00+02:00')); check(count($state->sent)===1);
});
test('a morning summary covering the same report suppresses its change notification per phone',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub,$catalogue]=fixture(); $worker->run($now);
    change($state,$now); change($state,$now,'maintenance');
    $row=$phones->devices($now->getTimestamp())[0]; $phones->enqueue($row,'2026-12-03',$now->getTimestamp()); $job=$phones->claim('2026-12-03',$now->getTimestamp());
    $phones->summary($job,MorningSummary::build($prefs,$catalogue,$state->snapshot,$now)); $phones->finish($job,'sent',$now->getTimestamp());
    $worker->run($now); check($state->sent===[]);
});
test('an already pending overnight event is cancelled when morning delivery covers it',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub,$catalogue]=fixture(); $worker->run($now);
    $night=new DateTimeImmutable('2026-12-03T22:00:00+02:00'); change($state,$night); $worker->run($night);
    $morning=new DateTimeImmutable('2026-12-04T07:00:00+02:00');
    $row=$phones->devices($morning->getTimestamp())[0]; $phones->enqueue($row,'2026-12-04',$morning->getTimestamp()); $job=$phones->claim('2026-12-04',$morning->getTimestamp());
    $phones->summary($job,MorningSummary::build($prefs,$catalogue,$state->snapshot,$morning)); $phones->finish($job,'sent',$morning->getTimestamp());
    $worker->run($morning); check($state->sent===[] && $pdo->query('SELECT status FROM change_deliveries')->fetchColumn()==='cancelled');
});
test('transient push failures retry with stable tags and bounded backoff',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now); change($state,$now); $state->outcome=null;
    check($worker->run($now)['retry']===1); $worker->run($now->modify('+59 seconds')); check(count($state->sent)===1);
    $state->outcome=['success'=>true,'expired'=>false]; check($worker->run($now->modify('+60 seconds'))['sent']===1);
    check($state->sent[0][1]['tag']===$state->sent[1][1]['tag']); $worker->run($now->modify('+5 minutes')); check(count($state->sent)===2);
});
test('five failed push attempts end the delivery and expired pending work is never backfilled',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now); change($state,$now); $state->outcome=['success'=>false,'expired'=>false];
    foreach([0,60,360,1260,4860,9000] as $seconds) $worker->run($now->modify("+$seconds seconds"));
    check(count($state->sent)===5 && $pdo->query('SELECT status FROM change_deliveries')->fetchColumn()==='failed');
    $worker->run($now->modify('+2 days')); check(count($state->sent)===5);
});
test('live leases are respected and abandoned sends recover after 120 seconds',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now); change($state,$now);
    $row=$phones->devices($now->getTimestamp())[0]; $events->observe($row,'54009','condition',$state->snapshot['reports'][0]['condition'],$now);
    $jobs=$events->claim($now->getTimestamp()); check(count($jobs)===1 && $events->claim($now->getTimestamp())===[]);
    $worker->run($now->modify('+60 seconds')); check($state->sent===[]);
    $worker->run($now->modify('+121 seconds')); check(count($state->sent)===1);
    $events->finish($jobs[0],'pending',$now->getTimestamp()+122); check($pdo->query('SELECT status FROM change_deliveries')->fetchColumn()==='sent');
});
test('opt-out and logout while fetching prevent alerts and preserve other phones',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub]=fixture();
    $other=$devices->signIn(['sub'=>'person','email'=>'person@example.com'],$prefs,$now->getTimestamp()); $devices->saveSubscription($other['id'],$sub); $worker->run($now); change($state,$now);
    $state->fetchHook=fn()=>$devices->revoke($device['id']); $worker->run($now); check(count($state->sent)===1);
});
test('per-kind opt-out cancels a pending retry before sending',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now); change($state,$now); $state->outcome=['success'=>false,'expired'=>false]; $worker->run($now);
    $prefs['trails'][0]['notifications']['condition']=false; $devices->savePreferences($device['id'],$prefs); $worker->run($now->modify('+1 minute'));
    check(count($state->sent)===1 && $pdo->query('SELECT status FROM change_deliveries')->fetchColumn()==='cancelled');
});
test('expired subscriptions are removed only if they were not replaced during sending',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub]=fixture(); $worker->run($now); change($state,$now);
    $replacement=[...$sub,'endpoint'=>'https://web.push.apple.com/new']; $state->outcome=['success'=>false,'expired'=>true]; $state->sendHook=fn()=>$devices->saveSubscription($device['id'],$replacement);
    $worker->run($now); check($devices->authenticate($device['token'],$now->getTimestamp())['subscription']===json_encode($replacement,JSON_THROW_ON_ERROR));
});
test('quiet-hour boundaries follow Finnish time through spring and autumn DST changes',function() {
    foreach(['2027-03-28T00:30:00Z'=>'2027-03-28T04:00:00Z','2026-10-25T00:30:00Z'=>'2026-10-25T05:00:00Z','2026-10-25T01:30:00Z'=>'2026-10-25T05:00:00Z'] as $from=>$to) check(TrailChanges::nextAllowed(new DateTimeImmutable($from))===(new DateTimeImmutable($to))->getTimestamp());
});
test('custom overnight quiet hours defer without spending attempts and release at the saved end',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture();
    $prefs['quietStart']='21:30'; $prefs['quietEnd']='08:45'; $devices->savePreferences($device['id'],$prefs); $worker->run($now);
    $night=new DateTimeImmutable('2026-12-03T21:30:00+02:00'); change($state,$night); $worker->run($night);
    $worker->run($night->modify('+1 minute')); check($state->sent===[]);
    check((int)$pdo->query('SELECT attempts FROM change_deliveries')->fetchColumn()===0);
    $worker->run(new DateTimeImmutable('2026-12-04T08:44:00+02:00')); check($state->sent===[]);
    check($worker->run(new DateTimeImmutable('2026-12-04T08:45:00+02:00'))['sent']===1);
    $worker->run(new DateTimeImmutable('2026-12-04T08:46:00+02:00')); check(count($state->sent)===1);
});
test('shortening quiet hours releases pending work on the next run and extending them still blocks',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now);
    $night=new DateTimeImmutable('2026-12-03T22:00:00+02:00'); change($state,$night); $worker->run($night);
    $prefs['quietStart']='22:00'; $prefs['quietEnd']='06:00'; $devices->savePreferences($device['id'],$prefs);
    $early=new DateTimeImmutable('2026-12-04T06:00:00+02:00'); check($worker->run($early)['sent']===1);
    $prefs['quietEnd']='09:00'; $devices->savePreferences($device['id'],$prefs);
    change($state,$early->modify('+1 minute'),'maintenance'); $worker->run($early->modify('+1 minute')); check(count($state->sent)===1);
    check($worker->run(new DateTimeImmutable('2026-12-04T09:00:00+02:00'))['sent']===1);
});
test('a retry crossing custom quiet hours waits without consuming further push attempts',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture();
    $prefs['quietStart']='10:01'; $prefs['quietEnd']='10:05'; $devices->savePreferences($device['id'],$prefs); $worker->run($now);
    change($state,$now); $state->outcome=['success'=>false,'expired'=>false]; check($worker->run($now)['retry']===1);
    check($state->sent[0][2]===60);
    $state->outcome=['success'=>true,'expired'=>false];
    foreach([1,2,3,4] as $minutes) $worker->run($now->modify("+$minutes minutes"));
    check(count($state->sent)===1 && (int)$pdo->query('SELECT attempts FROM change_deliveries')->fetchColumn()===1);
    check($worker->run($now->modify('+5 minutes'))['sent']===1 && count($state->sent)===2);
    check($state->sent[0][1]['tag']===$state->sent[1][1]['tag']);
});
test('account quiet-hour edits while fetching defer a queued event before sending',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now]=fixture(); $worker->run($now); change($state,$now);
    $prefs['quietStart']='09:00'; $prefs['quietEnd']='11:00';
    $state->fetchHook=fn()=>$devices->savePreferences($device['id'],$prefs);
    $worker->run($now); check($state->sent===[]);
    $state->fetchHook=null; check($worker->run($now->modify('+1 hour'))['sent']===1);
});
test('different accounts use their own hours and equal times permit overnight change alerts',function() {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub]=fixture();
    $otherPrefs=[...$prefs,'quietStart'=>'00:00','quietEnd'=>'00:00'];
    $other=$devices->signIn(['sub'=>'night-skier','email'=>'night@example.com'],$otherPrefs,$now->getTimestamp()); $devices->saveSubscription($other['id'],$sub);
    $worker->run($now); $night=new DateTimeImmutable('2026-12-03T22:00:00+02:00'); change($state,$night);
    check($worker->run($night)['sent']===1 && count($state->sent)===1);
    check((int)$pdo->query("SELECT COUNT(*) FROM change_deliveries WHERE status='pending'")->fetchColumn()===1);
    check($state->sent[0][2]===3600);
});
test('daytime, overnight and disabled quiet ranges have inclusive starts and exclusive ends',function() {
    foreach([
        ['2026-12-03T12:14:59+02:00','12:15','13:30','2026-12-03T12:14:59+02:00',1],
        ['2026-12-03T12:15:00+02:00','12:15','13:30','2026-12-03T13:30:00+02:00',0],
        ['2026-12-03T13:30:00+02:00','12:15','13:30','2026-12-03T13:30:00+02:00',3600],
        ['2026-12-03T23:59:30+02:00','00:00','08:00','2026-12-03T23:59:30+02:00',30],
        ['2026-12-04T00:00:00+02:00','00:00','08:00','2026-12-04T08:00:00+02:00',0],
        ['2026-12-03T23:00:00+02:00','00:00','00:00','2026-12-03T23:00:00+02:00',3600],
    ] as [$at,$start,$end,$next,$ttl]) {
        $now=new DateTimeImmutable($at); $prefs=['quietStart'=>$start,'quietEnd'=>$end];
        check(TrailChanges::nextAllowed($now,$prefs)===(new DateTimeImmutable($next))->getTimestamp(),$at);
        check(TrailChanges::deliveryTtl($now,$prefs)===$ttl,'TTL '.$at);
    }
});
test('custom DST boundaries cover the repeated hour and clamp skipped times to the clock jump',function() {
    foreach([
        ['2027-03-28T00:59:00Z','22:00','03:30','2027-03-28T01:00:00Z'],
        ['2027-03-28T01:00:00Z','22:00','03:30','2027-03-28T01:00:00Z'],
        ['2027-03-28T01:00:00Z','03:30','05:00','2027-03-28T02:00:00Z'],
        ['2026-10-25T00:30:00Z','03:30','03:45','2026-10-25T01:45:00Z'],
        ['2026-10-25T01:00:00Z','03:30','03:45','2026-10-25T01:45:00Z'],
        ['2026-10-25T01:44:59Z','03:30','03:45','2026-10-25T01:45:00Z'],
        ['2026-10-25T01:45:00Z','03:30','03:45','2026-10-25T01:45:00Z'],
    ] as [$at,$start,$end,$next]) {
        check(TrailChanges::nextAllowed(new DateTimeImmutable($at),['quietStart'=>$start,'quietEnd'=>$end])===(new DateTimeImmutable($next))->getTimestamp(),$at);
    }
    check(TrailChanges::deliveryTtl(new DateTimeImmutable('2026-10-25T00:29:30Z'),['quietStart'=>'03:30','quietEnd'=>'03:45'])===30);
    check(TrailChanges::deliveryTtl(new DateTimeImmutable('2027-03-28T00:59:30Z'),['quietStart'=>'03:30','quietEnd'=>'05:00'])===30);
});
test('quiet hours and provider TTL follow named zones including fractional offsets', function () {
    $ny = ['timeZone'=>'America/New_York','quietStart'=>'22:00','quietEnd'=>'07:00'];
    $at = new DateTimeImmutable('2026-12-04T03:00:00Z');
    check(TrailChanges::nextAllowed($at,$ny) === (new DateTimeImmutable('2026-12-04T12:00:00Z'))->getTimestamp());
    check(TrailChanges::deliveryTtl(new DateTimeImmutable('2026-12-04T02:59:00Z'),$ny) === 60);
    $nepal = [...$ny,'timeZone'=>'Asia/Kathmandu'];
    check(TrailChanges::nextAllowed(new DateTimeImmutable('2026-12-03T16:15:00Z'),$nepal) === (new DateTimeImmutable('2026-12-04T01:15:00Z'))->getTimestamp());
    $utc = [...$ny,'timeZone'=>'UTC'];
    check(TrailChanges::nextAllowed(new DateTimeImmutable('2026-12-03T22:00:00Z'),$utc) === (new DateTimeImmutable('2026-12-04T07:00:00Z'))->getTimestamp());
});
test('quiet-hour boundaries cover American and half-hour daylight-saving transitions', function () {
    $ny = ['timeZone'=>'America/New_York','quietStart'=>'01:30','quietEnd'=>'01:45'];
    foreach (['2027-11-07T05:40:00Z','2027-11-07T06:40:00Z'] as $date) check(TrailChanges::nextAllowed(new DateTimeImmutable($date),$ny) === (new DateTimeImmutable('2027-11-07T06:45:00Z'))->getTimestamp());
    $ny['quietStart'] = '02:30'; $ny['quietEnd'] = '04:00';
    check(TrailChanges::nextAllowed(new DateTimeImmutable('2027-03-14T07:00:00Z'),$ny) === (new DateTimeImmutable('2027-03-14T08:00:00Z'))->getTimestamp());
    $island = ['timeZone'=>'Australia/Lord_Howe','quietStart'=>'01:30','quietEnd'=>'01:45'];
    foreach (['2027-04-03T14:40:00Z','2027-04-03T15:10:00Z'] as $date) check(TrailChanges::nextAllowed(new DateTimeImmutable($date),$island) === (new DateTimeImmutable('2027-04-03T15:15:00Z'))->getTimestamp());
});
test('account timezone edits immediately re-evaluate queued change alerts without spending retries', function () {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now] = fixture();
    $now = new DateTimeImmutable('2026-12-04T03:00:00Z');
    $prefs['timeZone'] = 'America/New_York'; $devices->savePreferences($device['id'],$prefs);
    $worker->run($now); change($state,$now); $worker->run($now); check($state->sent === []);
    check((int)$pdo->query('SELECT attempts FROM change_deliveries')->fetchColumn() === 0);
    $prefs['timeZone'] = 'Asia/Tokyo'; $devices->savePreferences($device['id'],$prefs);
    check($worker->run($now->modify('+1 minute'))['sent'] === 1);
});
test('morning coverage uses the account local day across Helsinki midnight and timezone edits', function () {
    [$pdo,$devices,$phones,$events,$worker,$state,$device,$prefs,$now,$sub,$catalogue] = fixture();
    $now = new DateTimeImmutable('2026-12-03T21:55:00Z');
    $prefs['timeZone'] = 'America/New_York'; $devices->savePreferences($device['id'],$prefs);
    $worker->run($now); change($state,$now);
    $row = $phones->devices($now->getTimestamp())[0];
    $phones->enqueue($row,'2026-12-03',$now->getTimestamp(),MorningSummary::dayBounds($now,$prefs),$prefs['timeZone']);
    $job = $phones->claim('2026-12-03',$now->getTimestamp());
    $phones->summary($job,MorningSummary::build($prefs,$catalogue,$state->snapshot,$now)); $phones->finish($job,'sent',$now->getTimestamp());
    $worker->run($now->modify('+10 minutes')); check($state->sent === []);
    $prefs['timeZone'] = 'Pacific/Honolulu'; $devices->savePreferences($device['id'],$prefs);
    $worker->run($now->modify('+11 minutes')); check($state->sent === []);
});

echo "$tests change-alert tests passed on ".($dsn==='sqlite::memory:'?'sqlite':'mysql')."\n";

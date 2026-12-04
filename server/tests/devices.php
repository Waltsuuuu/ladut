<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

use Ladut\ApiError;
use Ladut\DeviceApi;
use Ladut\DeviceInput;
use Ladut\DeviceStore;
use Minishlink\WebPush\VAPID;

function check(bool $value, string $message = 'Assertion failed'): void { if (!$value) { throw new RuntimeException($message); } }
function rejected(Closure $run, int $status): void {
    try { $run(); } catch (ApiError $error) { check($error->status === $status, "Expected $status, got {$error->status}"); return; }
    throw new RuntimeException('Request was unexpectedly accepted');
}
$dsn = getenv('LADUT_TEST_MYSQL_DSN') ?: 'sqlite::memory:';
if ($dsn !== 'sqlite::memory:' && !preg_match('/(?:^|[;:])dbname=ladut_test(?:;|$)/D', $dsn)) { throw new RuntimeException('Refusing to use a non-test database'); }
$pdo = new PDO($dsn, getenv('LADUT_TEST_MYSQL_USER') ?: null, getenv('LADUT_TEST_MYSQL_PASSWORD') ?: null);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
foreach (['morning_deliveries', 'auth_limits', 'pairing_limits', 'pairing_codes', 'devices', 'accounts'] as $table) { $pdo->exec("DROP TABLE IF EXISTS $table"); }
$sql = file_get_contents(dirname(__DIR__) . '/migrations/001_devices.sql') . "\n" . file_get_contents(dirname(__DIR__) . '/migrations/002_google_accounts.sql') . "\n" . file_get_contents(dirname(__DIR__) . '/migrations/003_morning_delivery.sql') . "\n" . file_get_contents(dirname(__DIR__) . '/migrations/005_schedule_timezones.sql');
if ($dsn === 'sqlite::memory:') { $sql = str_replace(' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4', '', $sql); }
foreach (explode(';', $sql) as $statement) { if (trim($statement) !== '') $pdo->exec($statement); }
$store = new DeviceStore($pdo);
$now = 1800000000;
$preferences = ['version'=>1,'morningTime'=>'07:00','timeZone'=>'Europe/Helsinki','quietStart'=>'22:00','quietEnd'=>'07:00','trails'=>[['trailId'=>'54009','notifications'=>['enabled'=>true,'morning'=>true,'maintenance'=>false,'condition'=>true]]]];
$keys = VAPID::createVapidKeys();
$subscription = ['endpoint'=>'https://web.push.apple.com/test-token','keys'=>['p256dh'=>$keys['publicKey'],'auth'=>rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=')]];
$sent = [];
$outcome = ['success'=>true,'expired'=>false];
$api = new DeviceApi($store, ['54009'=>true], 'https://ladut.wheino.com', $keys['publicKey'], function ($subscription, $payload) use (&$sent, &$outcome): array { $sent[] = [$subscription,$payload]; return $outcome; });
$invoke = fn ($resource,$method,$body=[],$token=null,$at=null,$origin='https://ladut.wheino.com') => $api->handle($resource,$method,$origin,'application/json',$body,$token,'test-ip',$at ?? $now);
$tests = 0;
function test(string $name, Closure $run): void { global $tests; $run(); ++$tests; echo "PASS $name\n"; }

test('legacy preference records default to the previous quiet hours without a database migration', function () use ($preferences): void {
    $legacy = $preferences; unset($legacy['quietStart'], $legacy['quietEnd'], $legacy['timeZone']);
    check(DeviceInput::preferences($legacy, ['54009'=>true]) === $preferences);
});
test('unauthenticated requests cannot read preferences, subscribe or send push', function () use ($invoke): void {
    check($invoke('device','GET')['body'] === ['ready'=>true,'signedIn'=>false]);
    rejected(fn () => $invoke('device','PUT'),401);
    rejected(fn () => $invoke('subscription','POST'),401);
    rejected(fn () => $invoke('test','POST'),401);
});
test('legacy anonymous device tokens cannot authenticate in the account release', function () use ($pdo,$store,$now,$preferences): void {
    $token=bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO devices (id, token_hash, preferences, created_at) VALUES (?, ?, ?, ?)')->execute([bin2hex(random_bytes(16)),hash('sha256',$token),json_encode($preferences),$now]);
    check($store->authenticate($token,$now)===null);
    $pdo->prepare('DELETE FROM devices WHERE token_hash = ?')->execute([hash('sha256',$token)]);
});
test('state changes require exact origin and JSON content type', function () use ($invoke): void {
    rejected(fn () => $invoke('device','PUT',[],null,null,'https://evil.example'),403);
    rejected(fn () => DeviceApi::assertOrigin(null,'https://ladut.wheino.com','application/json'),403);
    rejected(fn () => DeviceApi::assertOrigin('https://ladut.wheino.com','https://ladut.wheino.com','text/plain'),403);
});
$created = null;
test('Google sign-in creates a private account and stores only a hashed device token', function () use ($store,$pdo,$invoke,$now,$preferences,&$created): void {
    $session = $store->signIn(['sub'=>'google-user-one','email'=>'one@example.com'], $preferences, $now);
    $created = ['cookie'=>$session['token']];
    $status = $invoke('device','GET',[],$created['cookie'])['body'];
    check($status['signedIn'] && $status['email'] === 'one@example.com' && !isset($status['token']));
    $row = $pdo->query('SELECT * FROM devices')->fetch(PDO::FETCH_ASSOC);
    check($row['token_hash'] === hash('sha256',$created['cookie']) && $row['token_hash'] !== $created['cookie']);
});
$token = $created['cookie'];
test('legacy pairing endpoint is disabled even for a valid-looking code', function () use ($invoke,$preferences): void {
    rejected(fn () => $invoke('device','POST',['code'=>'ABCD-EFGH-IJKL-MNOP','preferences'=>$preferences]),405);
});
test('preferences round-trip with independent toggles and strict trail validation', function () use ($invoke,$preferences,$token): void {
    $next = $preferences; $next['morningTime']='08:15'; $next['quietStart']='21:30'; $next['quietEnd']='08:45'; $next['trails'][0]['notifications']['enabled']=false;
    $invoke('device','PUT',['preferences'=>$next],$token);
    check($invoke('device','GET',[],$token)['body']['preferences'] === $next);
    foreach (['quietStart','quietEnd'] as $field) {
        foreach (['24:00','7:00','12:60','',null,2200] as $invalid) {
            $bad=[...$next,$field=>$invalid];
            rejected(fn () => $invoke('device','PUT',['preferences'=>$bad],$token),400);
        }
    }
    check($invoke('device','GET',[],$token)['body']['preferences'] === $next);
    $bad=$next; $bad['trails'][0]['notifications']['enabled']='false';
    rejected(fn () => $invoke('device','PUT',['preferences'=>$bad],$token),400);
    $bad=$next; $bad['trails'][0]['trailId']='unknown';
    rejected(fn () => $invoke('device','PUT',['preferences'=>$bad],$token),400);
});
test('accounts are isolated and a second phone restores the account preferences', function () use ($store,$invoke,$now,$preferences,$token): void {
    $other = $store->signIn(['sub'=>'google-user-two','email'=>'two@example.com'], $preferences, $now);
    $otherPreferences=$preferences; $otherPreferences['morningTime']='09:30';
    $first = $invoke('device','GET',[],$token)['body'];
    $invoke('device','PUT',['deviceId'=>$first['deviceId'],'preferences'=>$otherPreferences],$other['token']);
    check($invoke('device','GET',[],$token)['body']['preferences']['morningTime'] === '08:15');
    check($invoke('device','GET',[],$other['token'])['body']['preferences']['morningTime'] === '09:30');
    $secondPhone=$store->signIn(['sub'=>'google-user-one','email'=>'updated@example.com'], $preferences, $now);
    check($invoke('device','GET',[],$secondPhone['token'])['body']['preferences']['morningTime'] === '08:15');
    check($invoke('device','GET',[],$secondPhone['token'])['body']['preferences']['quietStart'] === '21:30');
    check($invoke('device','GET',[],$secondPhone['token'])['body']['preferences']['quietEnd'] === '08:45');
    check($invoke('device','GET',[],$other['token'])['body']['preferences']['quietStart'] === '22:00');
    check($invoke('device','GET',[],$token)['body']['email'] === 'updated@example.com');
    $invoke('device','PUT',['preferences'=>$otherPreferences],$secondPhone['token']);
    check($invoke('device','GET',[],$token)['body']['preferences']['morningTime'] === '09:30');
    $store->revoke($other['id']); $store->revoke($secondPhone['id']);
});
test('account switching revokes the browser previous session and push subscription', function () use ($store,$invoke,$now,$preferences,$subscription): void {
    $old=$store->signIn(['sub'=>'switch-one','email'=>'switch1@example.com'],$preferences,$now);
    $store->saveSubscription($old['id'],$subscription);
    $next=$store->signIn(['sub'=>'switch-two','email'=>'switch2@example.com'],$preferences,$now,$old['token']);
    check($store->authenticate($old['token'],$now)===null);
    $status=$invoke('device','GET',[],$next['token'])['body'];
    check($status['email']==='switch2@example.com' && !$status['subscribed']);
    $store->revoke($next['id']);
});
test('same account phones keep independent push subscriptions and logout preserves account choices', function () use ($store,$invoke,$now,$preferences,$subscription,$token): void {
    $phone=$store->signIn(['sub'=>'google-user-one','email'=>'one@example.com'],$preferences,$now);
    $invoke('subscription','POST',['subscription'=>$subscription],$phone['token']);
    check($invoke('device','GET',[],$phone['token'])['body']['subscribed']);
    check(!$invoke('device','GET',[],$token)['body']['subscribed']);
    $invoke('device','DELETE',[],$phone['token']);
    $again=$store->signIn(['sub'=>'google-user-one','email'=>'one@example.com'],$preferences,$now);
    check($invoke('device','GET',[],$again['token'])['body']['preferences']['morningTime']==='09:30');
    $store->revoke($again['id']);
});
test('subscription destinations cannot access arbitrary hosts, ports or embedded credentials', function () use ($subscription): void {
    foreach (['http://web.push.apple.com/a','https://127.0.0.1/a','https://web.push.apple.com.evil.example/a','https://user@web.push.apple.com/a','https://web.push.apple.com:444/a','https://web.push.apple.com/a#fragment'] as $endpoint) {
        rejected(fn () => DeviceInput::subscription([...$subscription,'endpoint'=>$endpoint]),400);
    }
    rejected(fn () => DeviceInput::subscription([...$subscription,'keys'=>['auth'=>'bad','p256dh'=>'bad']]),400);
});
test('only the current device can test its subscription and delivery is rate limited', function () use ($invoke,$subscription,$token,&$sent): void {
    $invoke('subscription','POST',['subscription'=>$subscription],$token);
    $status=$invoke('device','GET',[],$token)['body'];
    check($status['subscribed'] && !isset($status['subscription']));
    check($invoke('test','POST',[],$token)['body']['ok']);
    check(count($sent)===1 && $sent[0][1]['url']==='/');
    rejected(fn () => $invoke('test','POST',[],$token),429);
});
test('expired push subscriptions are removed without deleting a replacement', function () use ($invoke,$store,$subscription,$token,$now,&$outcome): void {
    $outcome=['success'=>false,'expired'=>true];
    rejected(fn () => $invoke('test','POST',[],$token,$now+61),410);
    check(!$invoke('device','GET',[],$token)['body']['subscribed']);
    $old=DeviceInput::subscription($subscription); $new=[...$old,'endpoint'=>'https://web.push.apple.com/replacement'];
    $id=$store->authenticate($token,$now)['id'];
    $store->saveSubscription($id,$new);
    $store->removeExpiredSubscription($id,json_encode($old,JSON_THROW_ON_ERROR));
    check($store->authenticate($token,$now)['subscription']===json_encode($new,JSON_THROW_ON_ERROR));
});
test('Google login attempts have an atomic per-address limit', function () use ($store,$now): void {
    for($i=0;$i<8;++$i) $store->attempt('another-ip',$now);
    rejected(fn () => $store->attempt('another-ip',$now),429);
    $store->attempt('another-ip',$now+60);
});
test('revocation and session expiry remove access', function () use ($invoke,$store,$token,$now): void {
    check($store->authenticate($token,$now+365*86400)===null);
    $invoke('device','DELETE',[],$token);
    rejected(fn () => $invoke('test','POST',[],$token),401);
    check(!$invoke('device','GET',[],$token)['body']['signedIn']);
});
test('named schedule timezones round-trip across account devices while invalid zones are rejected', function () use ($invoke,$store,$preferences,$token,$now): void {
    $token = $store->signIn(['sub'=>'google-user-one','email'=>'one@example.com'],$preferences,$now)['token'];
    $next = [...$preferences, 'timeZone'=>'America/New_York'];
    $invoke('device','PUT',['preferences'=>$next],$token);
    check($invoke('device','GET',[],$token)['body']['preferences']['timeZone'] === 'America/New_York');
    $other = $store->signIn(['sub'=>'google-user-one','email'=>'one@example.com'],$preferences,$now);
    check($invoke('device','GET',[],$other['token'])['body']['preferences']['timeZone'] === 'America/New_York');
    foreach (['Mars/Olympus','+02:00','CET','PST','',null,2] as $zone) rejected(fn () => $invoke('device','PUT',['preferences'=>[...$next,'timeZone'=>$zone]],$other['token']),400);
    foreach (['Asia/Kathmandu','Australia/Lord_Howe','UTC'] as $zone) {
        $invoke('device','PUT',['preferences'=>[...$next,'timeZone'=>$zone]],$other['token']);
        check($invoke('device','GET',[],$other['token'])['body']['preferences']['timeZone'] === $zone);
    }
});

echo "$tests device tests passed on ".$pdo->getAttribute(PDO::ATTR_DRIVER_NAME)."\n";

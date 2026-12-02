<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

use AntinLadut\ApiError;
use AntinLadut\DeviceApi;
use AntinLadut\DeviceInput;
use AntinLadut\DeviceStore;
use Minishlink\WebPush\VAPID;

function check(bool $value, string $message = 'Assertion failed'): void { if (!$value) { throw new RuntimeException($message); } }
function rejected(Closure $run, int $status): void {
    try { $run(); } catch (ApiError $error) { check($error->status === $status, "Expected $status, got {$error->status}"); return; }
    throw new RuntimeException('Request was unexpectedly accepted');
}
$dsn = getenv('ANTIN_TEST_MYSQL_DSN') ?: 'sqlite::memory:';
if ($dsn !== 'sqlite::memory:' && !preg_match('/(?:^|[;:])dbname=antin_ladut_test(?:;|$)/D', $dsn)) { throw new RuntimeException('Refusing to use a non-test database'); }
$pdo = new PDO($dsn, getenv('ANTIN_TEST_MYSQL_USER') ?: null, getenv('ANTIN_TEST_MYSQL_PASSWORD') ?: null);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
foreach (['pairing_limits', 'pairing_codes', 'devices'] as $table) { $pdo->exec("DROP TABLE IF EXISTS $table"); }
$sql = file_get_contents(dirname(__DIR__) . '/migrations/001_devices.sql');
if ($dsn === 'sqlite::memory:') { $sql = str_replace(' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4', '', $sql); }
foreach (explode(';', $sql) as $statement) { if (trim($statement) !== '') $pdo->exec($statement); }
$store = new DeviceStore($pdo);
$now = 1800000000;
$preferences = ['version'=>1,'morningTime'=>'07:00','trails'=>[['trailId'=>'54009','notifications'=>['enabled'=>true,'morning'=>true,'maintenance'=>false,'condition'=>true]]]];
$keys = VAPID::createVapidKeys();
$subscription = ['endpoint'=>'https://web.push.apple.com/test-token','keys'=>['p256dh'=>$keys['publicKey'],'auth'=>rtrim(strtr(base64_encode(random_bytes(16)), '+/', '-_'), '=')]];
$sent = [];
$outcome = ['success'=>true,'expired'=>false];
$api = new DeviceApi($store, ['54009'=>true], 'https://ladut.wheino.com', $keys['publicKey'], function ($subscription, $payload) use (&$sent, &$outcome): array { $sent[] = [$subscription,$payload]; return $outcome; });
$invoke = fn ($resource,$method,$body=[],$token=null,$at=null,$origin='https://ladut.wheino.com') => $api->handle($resource,$method,$origin,'application/json',$body,$token,'test-ip',$at ?? $now);
$tests = 0;
function test(string $name, Closure $run): void { global $tests; $run(); ++$tests; echo "PASS $name\n"; }

test('unauthenticated requests cannot read preferences, subscribe or send push', function () use ($invoke): void {
    check($invoke('device','GET')['body'] === ['ready'=>true,'paired'=>false]);
    rejected(fn () => $invoke('device','PUT'),401);
    rejected(fn () => $invoke('subscription','POST'),401);
    rejected(fn () => $invoke('test','POST'),401);
});
test('state changes require exact origin and JSON content type', function () use ($invoke): void {
    rejected(fn () => $invoke('device','POST',[],null,null,'https://evil.example'),403);
    rejected(fn () => DeviceApi::assertOrigin(null,'https://ladut.wheino.com','application/json'),403);
    rejected(fn () => DeviceApi::assertOrigin('https://ladut.wheino.com','https://ladut.wheino.com','text/plain'),403);
});
$created = null;
test('pairing consumes a hashed one-use code and stores only a hashed device token', function () use ($store,$pdo,$invoke,$now,$preferences,&$created): void {
    $code = $store->issueCode($now);
    $created = $invoke('device','POST',['code'=>strtolower($code),'preferences'=>$preferences]);
    check($created['body']['paired'] && isset($created['cookie']) && !isset($created['body']['token']));
    $row = $pdo->query('SELECT * FROM devices')->fetch(PDO::FETCH_ASSOC);
    check($row['token_hash'] === hash('sha256',$created['cookie']) && $row['token_hash'] !== $created['cookie']);
    check((int)$pdo->query('SELECT COUNT(*) FROM pairing_codes')->fetchColumn() === 0);
    rejected(fn () => $invoke('device','POST',['code'=>$code,'preferences'=>$preferences]),403);
});
$token = $created['cookie'];
test('pairing expiry and paired-device replacement cannot silently create sessions', function () use ($store,$invoke,$now,$preferences,$token): void {
    $code = $store->issueCode($now);
    rejected(fn () => $invoke('device','POST',['code'=>$code,'preferences'=>$preferences],null,$now+901),403);
    rejected(fn () => $invoke('device','POST',['code'=>$code,'preferences'=>$preferences],$token),409);
});
test('preferences round-trip with independent toggles and strict trail validation', function () use ($invoke,$preferences,$token): void {
    $next = $preferences; $next['morningTime']='08:15'; $next['trails'][0]['notifications']['enabled']=false;
    $invoke('device','PUT',['preferences'=>$next],$token);
    check($invoke('device','GET',[],$token)['body']['preferences'] === $next);
    $bad=$next; $bad['trails'][0]['notifications']['enabled']='false';
    rejected(fn () => $invoke('device','PUT',['preferences'=>$bad],$token),400);
    $bad=$next; $bad['trails'][0]['trailId']='unknown';
    rejected(fn () => $invoke('device','PUT',['preferences'=>$bad],$token),400);
});
test('a second paired device cannot read or overwrite the first device preferences', function () use ($store,$invoke,$now,$preferences,$token): void {
    $otherPreferences = $preferences;
    $otherPreferences['morningTime'] = '09:30';
    $code = DeviceInput::pairingCode($store->issueCode($now));
    $other = $store->pair($code, $otherPreferences, $now);
    $first = $invoke('device','GET',[],$token)['body'];
    $invoke('device','PUT',['deviceId'=>$first['deviceId'],'preferences'=>$otherPreferences],$other['token']);
    check($invoke('device','GET',[],$token)['body']['preferences']['morningTime'] === '08:15');
    check($invoke('device','GET',[],$other['token'])['body']['preferences']['morningTime'] === '09:30');
    $store->revoke($other['id']);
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
test('pairing brute-force attempts have an atomic per-address limit', function () use ($store,$now): void {
    for($i=0;$i<8;++$i) $store->attempt('another-ip',$now);
    rejected(fn () => $store->attempt('another-ip',$now),429);
    $store->attempt('another-ip',$now+60);
});
test('revocation and session expiry remove access', function () use ($invoke,$store,$token,$now): void {
    check($store->authenticate($token,$now+365*86400)===null);
    $invoke('device','DELETE',[],$token);
    rejected(fn () => $invoke('test','POST',[],$token),401);
    check(!$invoke('device','GET',[],$token)['body']['paired']);
});
echo "$tests device tests passed on ".$pdo->getAttribute(PDO::ATTR_DRIVER_NAME)."\n";

<?php

declare(strict_types=1);

require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/vendor/autoload.php';

use AntinLadut\ApiError;
use AntinLadut\GoogleLogin;
use Firebase\JWT\JWT;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;

function check(bool $value): void { if (!$value) throw new RuntimeException('Assertion failed'); }
function reject(Closure $run): void {
    try { $run(); } catch (ApiError $error) { check(in_array($error->status,[400,403,503],true)); return; }
    throw new RuntimeException('Invalid login was accepted');
}
$tests=0;
function test(string $name, Closure $run): void { global $tests; $run(); ++$tests; echo "PASS $name\n"; }
$now=time();
$config=['origin'=>'https://ladut.wheino.com','google'=>['clientId'=>'test.apps.googleusercontent.com','clientSecret'=>'test-only-secret']];
$preferences=['version'=>1,'morningTime'=>'07:00','trails'=>[]];
$start=GoogleLogin::begin($config,$preferences,$now);
$pending=$start['pending'];
$claims=['iss'=>'https://accounts.google.com','aud'=>$config['google']['clientId'],'sub'=>'123456789','email'=>'person@example.com','email_verified'=>true,'nonce'=>$pending['nonce'],'iat'=>$now,'exp'=>$now+3600];

test('login uses fixed callback, minimal scopes, unique state/nonce and S256 PKCE',function () use ($config,$preferences,$now,$start,$pending): void {
    parse_str(parse_url($start['url'],PHP_URL_QUERY),$query);
    check(str_starts_with($start['url'],'https://accounts.google.com/o/oauth2/v2/auth?'));
    check($query['redirect_uri']==='https://ladut.wheino.com/api/auth.php');
    check($query['scope']==='openid email' && !isset($query['access_type']));
    check($query['state']===$pending['state'] && $query['nonce']===$pending['nonce']);
    check($query['code_challenge_method']==='S256');
    check($query['code_challenge']===rtrim(strtr(base64_encode(hash('sha256',$pending['verifier'],true)),'+/','-_'),'='));
    $second=GoogleLogin::begin($config,$preferences,$now)['pending'];
    check($second['state']!==$pending['state'] && $second['nonce']!==$pending['nonce']);
    check(!GoogleLogin::configured([]));
    reject(fn()=>GoogleLogin::begin([],$preferences,$now));
});
test('callback rejects absent, mismatched and expired browser-bound state',function () use ($pending,$now): void {
    GoogleLogin::assertCallback($pending,$pending['state'],$now);
    reject(fn()=>GoogleLogin::assertCallback(null,$pending['state'],$now));
    reject(fn()=>GoogleLogin::assertCallback($pending,'wrong',$now));
    reject(fn()=>GoogleLogin::assertCallback($pending,[],$now));
    reject(fn()=>GoogleLogin::assertCallback($pending,$pending['state'],$now+600));
});
test('verified claims require correct audience, issuer, expiry, nonce and verified email',function () use ($claims,$config,$pending,$now): void {
    check(GoogleLogin::identity($claims,$config['google']['clientId'],$pending['nonce'],$now)===['sub'=>'123456789','email'=>'person@example.com']);
    foreach ([['aud'=>'another-client'],['iss'=>'https://evil.example'],['exp'=>$now],['nonce'=>'wrong'],['nonce'=>null],['email_verified'=>false],['email'=>'not-email'],['sub'=>''],['azp'=>'other']] as $change) {
        reject(fn()=>GoogleLogin::identity([...$claims,...$change],$config['google']['clientId'],$pending['nonce'],$now));
    }
});
// Exercise the real Google verifier with locally signed RSA JWTs and a mock Google JWKS response.
$key=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
openssl_pkey_export($key,$private);
$details=openssl_pkey_get_details($key);
$base64=fn(string $value): string=>rtrim(strtr(base64_encode($value),'+/','-_'),'=');
$jwks=['keys'=>[['kty'=>'RSA','kid'=>'test-key','alg'=>'RS256','use'=>'sig','n'=>$base64($details['rsa']['n']),'e'=>$base64($details['rsa']['e'])]]];
$exchange=function(array $payload, ?string $signingKey=null) use ($private,$jwks,$config,$pending): array {
    $jwt=JWT::encode($payload,$signingKey??$private,'RS256','test-key');
    $history=[];
    $mock=new MockHandler([
        new Response(200,['Content-Type'=>'application/json'],json_encode(['access_token'=>'unused-test-token','token_type'=>'Bearer','id_token'=>$jwt])),
        new Response(200,['Content-Type'=>'application/json','Cache-Control'=>'public,max-age=3600'],json_encode($jwks)),
    ]);
    $stack=HandlerStack::create($mock); $stack->push(Middleware::history($history));
    $identity=GoogleLogin::exchange($config,$pending,'test-code',new Client(['handler'=>$stack]));
    check(count($history)===2);
    check((string)$history[0]['request']->getUri()==='https://oauth2.googleapis.com/token');
    parse_str((string)$history[0]['request']->getBody(),$body);
    check($body['code_verifier']===$pending['verifier'] && $body['client_secret']==='test-only-secret');
    check((string)$history[1]['request']->getUri()==='https://www.googleapis.com/oauth2/v3/certs');
    return $identity;
};
test('real Google library validates RSA signature and authorization-code exchange',function () use ($exchange,$claims): void {
    check($exchange($claims)['sub']==='123456789');
});
test('signed tokens with wrong audience or replay nonce are rejected',function () use ($exchange,$claims): void {
    reject(fn()=>$exchange([...$claims,'aud'=>'other.apps.googleusercontent.com']));
    reject(fn()=>$exchange([...$claims,'nonce'=>'other-flow']));
    reject(fn()=>$exchange([...$claims,'exp'=>time()-100]));
});
test('forged signature cannot create an identity',function () use ($exchange,$claims): void {
    $other=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
    openssl_pkey_export($other,$otherPrivate);
    reject(fn()=>$exchange($claims,$otherPrivate));
});
echo "$tests Google login tests passed\n";

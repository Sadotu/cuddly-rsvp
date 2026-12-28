import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../supabase/functions/feedback/handler.mjs';

async function run(input, slot=true, delivered=true) {
    const calls = [];
    const req = new Request('https://example.org', {
        headers:{origin:'https://cuddlycouch.nl','cf-connecting-ip':'192.0.2.1','content-type':'application/json'},
        method:'POST', body:JSON.stringify({message:'My feedback',recipient:'Nick',...input})
    });
    const response = await handle(req, key => key+'@example.org', async (url, init) => {
        if (url.endsWith('feedback_settings')) return Response.json({
            FEEDBACK_RATE_SECRET:'test', FEEDBACK_ELMA:'FEEDBACK_ELMA@example.org',
            FEEDBACK_NICK:'FEEDBACK_NICK@example.org', FEEDBACK_RAJIV:'FEEDBACK_RAJIV@example.org'
        });
        calls.push(JSON.parse(init.body));
        if (url.endsWith('take_feedback_slot')) return Response.json(slot);
        return delivered ? Response.json({id:'ok'}) : new Response(null,{status:500});
    });
    return {status:response.status,calls};
}

const names = ['Elma','Nick','Rajiv'];
for (const recipient of [...names,'team']) {
    test('Route to '+recipient, async () => {
        const {status,calls} = await run({recipient});
        assert.equal(status,204);
        assert.equal(calls.length,2);
        assert.deepEqual(Object.keys(calls[0]),['bucket']);
        assert.ok(!calls[0].bucket.includes('192.0.2.1'));
        const targets = recipient === 'team' ? names : [recipient];
        assert.deepEqual(calls[1].to,targets.map(n=>'FEEDBACK_'+n.toUpperCase()+'@example.org'));
        assert.equal(calls[1].text.split('\n')[0],'Sent to: '+targets.join(', '));
        assert.match(calls[1].text,/Name: Not provided/);
    });
}
test('Reject invalid input before sending',async () => {
    for(const input of [{recipient:'other'},{message:' '},{message:'x'.repeat(5001)},{email:'invalid'}])
        assert.deepEqual(await run(input),{status:400,calls:[]});
    assert.deepEqual(await run({website:'spam'}),{status:204,calls:[]});
});
test('Rate limit and provider failure',async () => {
    const blocked = await run({},false);
    assert.equal(blocked.status,429);
    assert.equal(blocked.calls.length,1);
    assert.equal((await run({},true,false)).status,502);
});

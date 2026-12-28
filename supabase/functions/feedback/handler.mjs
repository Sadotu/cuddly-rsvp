const team = ['Elma', 'Nick', 'Rajiv'];
const origins = ['https://cuddlycouch.nl', 'https://www.cuddlycouch.nl'];
const address = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

async function tokenFor(ip, secret) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret),
        {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
    const bytes = await crypto.subtle.sign('HMAC', key, enc.encode(ip));
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

export async function handle(request, env, send) {
    const origin = request.headers.get('origin');
    if (!origins.includes(origin)) return new Response(null, {status:403});
    const reply = status => new Response(null, {status, headers:{
        'Access-Control-Allow-Origin': origin, 'Vary':'Origin',
        'Access-Control-Allow-Methods':'POST, OPTIONS',
        'Access-Control-Allow-Headers':'content-type, authorization',
        'Cache-Control':'no-store'
    }});
    if (request.method === 'OPTIONS') return reply(204);
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(415);
    let data;
    try {
        let raw = '';
        const decoder = new TextDecoder();
        for await (const chunk of request.body) {
            raw += decoder.decode(chunk, {stream:true});
            if (raw.length > 32768) return reply(413);
        }
        data = JSON.parse(raw + decoder.decode());
    } catch { return reply(400); }
    if (!data || typeof data !== 'object') return reply(400);
    if (data.website) return reply(204);
    const {recipient, name='', email='', message} = data;
    if (![name,email,message].every(v => typeof v === 'string') ||
        !message.trim() || message.length > 5000 || name.length > 100 ||
        /[\r\n]/.test(name) || email.length > 254 || (email && !address.test(email)) ||
        (recipient !== 'team' && !team.includes(recipient))) return reply(400);

    const ip = request.headers.get('cf-connecting-ip');

    const service = env('SUPABASE_SERVICE_ROLE_KEY');
    const api = env('RESEND_API_KEY');
    const from = env('FEEDBACK_FROM');
    const names = recipient === 'team' ? team : [recipient];
    if (!ip || !service || !api || !from) return reply(503);

    try {
        const settings = await send(env('SUPABASE_URL') + '/rest/v1/rpc/feedback_settings', {
            method:'POST', signal:AbortSignal.timeout(3000),
            headers:{apikey:service, Authorization:'Bearer ' + service, 'Content-Type':'application/json'},
            body:'{}'
        });
        if (!settings.ok) return reply(503);
        const config = await settings.json();
        const secret = config.FEEDBACK_RATE_SECRET;
        const to = names.map(n => config['FEEDBACK_' + n.toUpperCase()]);
        if (!secret || !to.every(v => v && address.test(v))) return reply(503);
        const slot = await send(env('SUPABASE_URL') + '/rest/v1/rpc/take_feedback_slot', {
            method:'POST', signal:AbortSignal.timeout(4000),
            headers:{apikey:service, Authorization:'Bearer ' + service, 'Content-Type':'application/json'},
            body:JSON.stringify({bucket:await tokenFor(ip, secret)})
        });
        if (!slot.ok) return reply(503);
        const allowed = await slot.json();
        if (allowed !== true) return reply(allowed === false ? 429 : 503);

        const text = [
            'Sent to: ' + names.join(', '),
            recipient === 'team' ? 'The whole team received this message.' :
                'Please share only an anonymised summary with the team. Do not forward this email.',
            '', 'Name: ' + (name.trim() || 'Not provided'),
            'Email: ' + (email || 'Not provided'), '', 'Feedback:', message.trim()
        ].join('\n');
        const result = await send('https://api.resend.com/emails', {
            method:'POST', signal:AbortSignal.timeout(10000),
            headers:{Authorization:'Bearer ' + api, 'Content-Type':'application/json'},
            body:JSON.stringify({from, to, subject:'Cuddly Couch feedback', text})
        });
        return reply(result.ok && (await result.json()).id ? 204 : 502);
    } catch { return reply(503); }
}

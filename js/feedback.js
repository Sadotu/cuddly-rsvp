const form = document.querySelector('#feedback');
const button = form.querySelector('button');
const error = document.querySelector('#error');
button.disabled = false;
form.addEventListener('change', ({target}) => {
    if (target.name !== 'recipient') return;
    document.querySelector('#notice').textContent = target.value === 'team'
        ? 'Elma, Nick and Rajiv will all receive your message and any contact details you provide.'
        : 'Only ' + target.value + ' will receive your message and any contact details. The other two will get an anonymised summary.';
});
form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    if (!data.message.trim()) {
        error.textContent = 'Please write a message first.';
        return;
    }
    error.textContent = '';
    button.disabled = true;
    button.textContent = 'Sending…';
    const fields = form.querySelectorAll('input, textarea');
    fields.forEach(field => field.disabled = true);
    try {
        const response = await fetch(SUPABASE_URL + '/functions/v1/feedback', {
            method: 'POST', headers: {'Content-Type':'application/json', Authorization:'Bearer ' + SUPABASE_ANON_KEY},
            body: JSON.stringify(data), signal: AbortSignal.timeout(20000)
        });
        if (response.status === 429) {
            error.textContent = 'Too many messages from this network. Please try again in an hour.';
            return;
        }
        if (!response.ok) throw new Error();
        form.reset();
        form.hidden = document.querySelector('#intro').hidden = true;
        const thanks = document.querySelector('#thanks');
        thanks.hidden = false;
        thanks.focus();
    } catch {
        error.textContent = 'We couldn’t confirm delivery. Your message is still here. Please check your details and try again later.';
    } finally {
        fields.forEach(field => field.disabled = false);
        button.disabled = false;
        button.textContent = 'Send feedback';
    }
});

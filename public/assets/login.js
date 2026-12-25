import { $, api, showError, token } from './common.js';
$('host').textContent = location.host;
if (token()) api('/auth/me').then(() => location.replace('/dashboard')).catch(showError);
$('login').onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
        const result = await api('/auth/login','POST',{email:$('email').value, password:$('password').value});
        localStorage.setItem('authToken', result.token);
        localStorage.setItem('user', JSON.stringify(result.user));
        location.replace('/dashboard');
    } catch (error) { showError(error); }
    finally { button.disabled = false; }
};

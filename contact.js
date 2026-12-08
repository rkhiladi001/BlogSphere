
/* RK BlogSphere - Contact Form */
(() => {
  'use strict';

  const form = document.getElementById('rkContactForm');
  if (!form) return;

  const status = document.getElementById('contactStatus');
  const button = document.getElementById('contactSubmit');

  function showStatus(message, success) {
    status.textContent = message;
    status.style.color = success ? '#16a34a' : '#dc2626';
  }

  function init() {
    const config = window.BLOGSPHERE_CONFIG || {};
    const url = config.SUPABASE_URL;
    const key = config.SUPABASE_ANON_KEY;

    if (!url || !key || !window.supabase) {
      showStatus(
        'Contact service is not configured. Please try again later.',
        false
      );
      button.disabled = true;
      return;
    }

    const db = typeof window.getRKSupabaseClient === 'function'
      ? window.getRKSupabaseClient()
      : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(url, key));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      const name = document.getElementById('contactName')
        .value.trim();

      const email = document.getElementById('contactEmail')
        .value.trim();

      const subject = document.getElementById('contactSubject')
        .value.trim();

      const message = document.getElementById('contactMessage')
        .value.trim();

      const website = document.getElementById('contactWebsite')
        .value.trim();

      // Honeypot anti-bot check
      if (website) {
        showStatus('Unable to submit this message.', false);
        return;
      }

      if (!name || !email || !subject || !message) {
        showStatus('Please fill in all required fields.', false);
        return;
      }

      if (name.length > 100 ||
          email.length > 254 ||
          subject.length > 150 ||
          message.length > 5000) {
        showStatus('One or more fields are too long.', false);
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showStatus('Please enter a valid email address.', false);
        return;
      }

      button.disabled = true;
      button.textContent = 'Sending...';

      showStatus('Sending your message...', true);

      try {
        const { error } = await db
          .from('contact_messages')
          .insert([{
            name,
            email,
            subject,
            message
          }]);

        if (error) throw error;

        showStatus(
          'Your message has been sent successfully!',
          true
        );

        form.reset();

      } catch (error) {
        console.error('Contact form error:', error);

        showStatus(
          'Message could not be sent. Please try again later.',
          false
        );

      } finally {
        button.disabled = false;
        button.textContent = 'Send Message';
      }
    });
  }

  init();
})();

// functions/submit.js
export async function onRequestPost(context) {
  try {
    const data = await context.request.formData();
    const name = data.get('name');
    const email = data.get('email');
    const message = data.get('message');

    // Structural field data validation pass
    if (!name || !email || !message) {
      return new Response(JSON.stringify({ error: 'Please fill out all fields.' }), { 
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Direct background pipeline fetch request to Zoho's secure server API
    const response = await fetch('https://zoho.com', {
      method: 'POST',
      headers: {
        'Authorization': `Zoho-oauthtoken ${context.env.ZOHO_PASSWORD}`, // Secure container key
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fromAddress: "support@yogawithjen.life",
        toAddress: "support@yogawithjen.life",
        subject: `🌐 New Website Contact Form Entry from ${name}`,
        content: `You received a message via your website contact form:\n\nName: ${name}\nEmail: ${email}\n\nMessage:\n${message}`
      })
    });

    if (!response.ok) {
      throw new Error('Failed to deliver message via the Zoho Mail distribution cluster.');
    }

    return new Response(JSON.stringify({ success: true }), { 
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

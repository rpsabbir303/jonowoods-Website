export async function onRequestPost(context) {
  try {
    const data = await context.request.formData();

    return new Response(
      JSON.stringify({
        success: true,
        message: "POST /submit is working.",
        method: context.request.method,
        path: new URL(context.request.url).pathname,
        fields: {
          name: Boolean(data.get("name")),
          email: Boolean(data.get("email")),
          subject: Boolean(data.get("subject")),
          message: Boolean(data.get("message")),
          turnstile: Boolean(data.get("cf-turnstile-response")),
          website: Boolean(data.get("website"))
        }
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: String(error)
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  }
}
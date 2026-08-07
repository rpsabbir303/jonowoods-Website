export async function onRequest(context) {
  const url = new URL(context.request.url);

  const clientId = context.env.GITHUB_CLIENT_ID;
  const clientSecret = context.env.GITHUB_CLIENT_SECRET;

  if (url.pathname === "/oauth") {
    const redirect = `https://github.com/login/oauth/authorize?client_id=${clientId}&scope=repo`;
    return Response.redirect(redirect, 302);
  }

  if (url.pathname === "/oauth/callback") {
    const code = url.searchParams.get("code");

    const response = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
        }),
      }
    );

    const data = await response.json();

    return new Response(
      `
      <script>
        window.opener.postMessage(
          "authorization:${JSON.stringify(data)}",
          "*"
        );
        window.close();
      </script>
      `,
      {
        headers: {
          "Content-Type": "text/html",
        },
      }
    );
  }

  return new Response("Not found", { status: 404 });
}

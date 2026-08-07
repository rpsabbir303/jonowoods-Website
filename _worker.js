export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/oauth") {
      return new Response("OAUTH WORKER IS RUNNING");
    }

// Decap CMS OAuth callback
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
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    }
  );

  const data = await response.json();

  return new Response(
    `
    <!doctype html>
    <html>
    <body>
    <script>
      (function() {
        const message = {
          token: "${data.access_token}",
          provider: "github"
        };

        window.opener.postMessage(
          "authorization:" + JSON.stringify(message),
          "*"
        );

        window.close();
      })();
    </script>
    </body>
    </html>
    `,
    {
      headers: {
        "Content-Type": "text/html",
      },
    }
  );
}

    // Existing Sveltia auth support
    if (url.pathname.startsWith("/api/auth")) {
      const sveltiaUrl = new URL("https://sveltia.org");
      sveltiaUrl.search = url.search;
      return fetch(sveltiaUrl.toString(), request);
    }

    // Normal website files
    return env.ASSETS.fetch(request);
  }
};

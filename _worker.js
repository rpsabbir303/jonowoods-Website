export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Start OAuth
    if (url.pathname === "/oauth") {
      const github = new URL(
        "https://github.com/login/oauth/authorize"
      );

      github.searchParams.set(
        "client_id",
        env.GITHUB_CLIENT_ID
      );

      github.searchParams.set(
        "redirect_uri",
        "https://yogawithjen.life/oauth/callback"
      );

      github.searchParams.set(
        "scope",
        "repo"
      );

      return Response.redirect(github.toString(), 302);
    }


    // OAuth callback
    if (url.pathname === "/oauth/callback") {
      const code = url.searchParams.get("code");

      const tokenResponse = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
          body: new URLSearchParams({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
          }),
        }
      );

      const token = await tokenResponse.json();

      return new Response(
  JSON.stringify(token, null, 2),
  {
    headers: {
      "Content-Type": "application/json",
    },
  }
);


      return new Response(
        `
        <!doctype html>
        <html>
        <body>
        <script>
          const auth = {
            token: "${token.access_token}",
            provider: "github"
          };

          window.opener.postMessage(
            "authorization:" + JSON.stringify(auth),
            window.location.origin
          );

          window.close();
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


    return env.ASSETS.fetch(request);
  }
};

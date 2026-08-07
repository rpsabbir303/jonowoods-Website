export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Decap CMS OAuth start
    if (url.pathname === "/oauth") {
      const githubUrl = new URL(
        "https://github.com/login/oauth/authorize"
      );

      githubUrl.searchParams.set(
        "client_id",
        env.GITHUB_CLIENT_ID
      );

      githubUrl.searchParams.set(
        "scope",
        "repo"
      );

      githubUrl.searchParams.set(
        "redirect_uri",
        "https://yogawithjen.life/oauth/callback"
      );

      return Response.redirect(githubUrl.toString(), 302);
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
        <script>
          const data = ${JSON.stringify(data)};

          window.opener.postMessage(
            "authorization:" + JSON.stringify(data),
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

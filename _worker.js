export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    
    // Intercept login requests and point them to the secure Sveltia service
    if (url.pathname.startsWith('/api/auth')) {
      const sveltiaUrl = new URL('https://sveltia.org');
      sveltiaUrl.search = url.search;
      return fetch(sveltiaUrl.toString(), request);
    }
    
    // Otherwise, carry on loading your standard yoga pages
    return env.ASSETS.fetch(request);
  }
};

```js
export function onRequest(context) {
  return new Response(
    JSON.stringify({
      success: true,
      message: "API Function is working.",
      path: new URL(context.request.url).pathname,
      method: context.request.method
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json"
      }
    }
  );
}
```

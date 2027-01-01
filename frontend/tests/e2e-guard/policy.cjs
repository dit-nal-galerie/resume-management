/* global URL, module */
function isAllowedRequest(rawUrl, method, resourceType, origin) {
  try {
    const url = new URL(rawUrl);

    return (
      url.origin === origin &&
      (method === 'GET' || method === 'HEAD') &&
      !['fetch', 'xhr', 'eventsource', 'websocket'].includes(resourceType)
    );
  } catch {
    return false;
  }
}

function isViteSocket(rawUrl, port) {
  try {
    const url = new URL(rawUrl);

    return (
      url.protocol === 'ws:' &&
      url.hostname === 'localhost' &&
      url.port === port &&
      url.pathname === '/'
    );
  } catch {
    return false;
  }
}

module.exports = { isAllowedRequest, isViteSocket };

# Build the QA-stripped public bundle first; server.js serves dist-web
# by default and fails closed without it (never the source tree).
web: node scripts/build_web.js && node server.js

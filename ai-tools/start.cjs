#!/usr/bin/env node
// Resolve the tools from this directory even when a client uses another cwd.
require('tsx/cjs');
require('./server.ts');

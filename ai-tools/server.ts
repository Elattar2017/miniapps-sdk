import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { logger } from '../src/utils/logger';
import { definitions, call } from './tools';
import { InputError } from './draft';
import { check, parity } from './coverage';

logger.setEnabled(false);
async function main() {
  const [command, name] = process.argv.slice(2);
  if (command === 'check' || command === 'record') {
    console.log(JSON.stringify(check(command === 'record')));
    return;
  }
  parity();
  if (command === 'config') {
    console.log(
      JSON.stringify(
        {
          mcpServers: {
            miniapps: { command: process.execPath, args: [require.resolve('./start.cjs'), 'serve'] },
          },
        },
        null,
        2,
      ),
    );
    return;
  }
  if (command === 'list') {
    console.log(JSON.stringify(definitions));
    return;
  }
  if (command === 'call') {
    let text = '';
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      text += chunk;
      if (text.length > 512000) throw new InputError('Request too large.');
    }
    let args: unknown;
    try {
      args = JSON.parse(text || '{}');
    } catch {
      throw new InputError('Invalid JSON input.');
    }
    console.log(JSON.stringify(await call(name, args)));
    return;
  }
  if (command && command !== 'serve')
    throw new InputError('Use serve, config, list, call NAME, check or record.');
  const server = new Server(
    { name: 'miniapps', version: '1.0.0' },
    {
      capabilities: { tools: {} },
      instructions:
        'Local Miniapps draft tools. Only use synthetic unsigned inputs. No credentials, live service access, signing or publishing.',
    },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: definitions }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const output = await call(params.name, params.arguments ?? {});
      return {
        content: [{ type: 'text', text: JSON.stringify(output) }],
        structuredContent: output as Record<string, unknown>,
      };
    } catch (error) {
      return {
        isError: true,
        content: [
          { type: 'text', text: error instanceof InputError ? error.message : 'Invalid tool input.' },
        ],
      };
    }
  });
  await server.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 600000 }));
}
main().catch((error) => {
  console.error(
    error instanceof InputError || ['check', 'record'].includes(process.argv[2])
      ? error.message
      : 'Miniapps tool failed. Run check to verify workspace compatibility.',
  );
  process.exitCode = 1;
});

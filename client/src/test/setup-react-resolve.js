import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localNodeModules = path.resolve(__dirname, '../../node_modules');
const localReact = path.join(localNodeModules, 'react');
const localReactDom = path.join(localNodeModules, 'react-dom');

if (fs.existsSync(localReact) && fs.existsSync(localReactDom)) {
  const originalResolveFilename = Module._resolveFilename;
  const clientAnchor = path.resolve(__dirname, '../../package.json');

  Module._resolveFilename = function resolveClientReact(request, parent, isMain, options) {
    if (
      request === 'react' ||
      request.startsWith('react/') ||
      request === 'react-dom' ||
      request.startsWith('react-dom/')
    ) {
      try {
        return originalResolveFilename.call(
          this,
          request,
          { id: clientAnchor, filename: clientAnchor, paths: [localNodeModules] },
          isMain,
          options
        );
      } catch {
        // Fall back to default resolution if subpath doesn't exist locally
      }
    }
    return originalResolveFilename.call(this, request, parent, isMain, options);
  };
}

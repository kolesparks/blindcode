import http from "http";
import fs from "fs/promises";
import crypto from "crypto";

if (!process.env.OPENAI_API_KEY) {
  throw new Error("OPENAI_API_KEY env var not set");
}

const apiKeyBuffer = Buffer.from(process.env.API_KEY, "utf-8");

function parseReqBody(req) {
 return new Promise((resolve, reject) => {
  let body = ''; 

  req.on('data', (chunk) => {
    body += chunk;
  });

  req.on('end', () => {
    resolve(body);
  });
  req.on('err', (err) => {
    reject(err);
  });
 });
}
let indexHtml = '';

fs.readFile('./index.html', 'utf-8').then((fileContent) => {
 indexHtml = fileContent;
});



let currentProject = 'pgjobs';

const server = http.createServer((req, res) => { 
  const url = new URL(req.url.replace("//", "/"), 'http://localhost:6543');
  
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
    res.end(indexHtml);
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/openai/v1/realtime/client_secrets') {
    fetch('https://api.openai.com/v1/realtime/client_secrets', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
        'OpenAI-Saftey-Identifier': '1'
      },
      body: JSON.stringify({
        session: {
          type: 'realtime',
          model: 'gpt-realtime-2',
          audio: {
            output: {
              voice: 'cedar'
            }
          },
          reasoning: {
            effort: "minimal",
          },
          max_output_tokens: 4096,
          instructions: "You are part of a Speech-to-speech Integrated Development Environment with no screen. You are the interpreter and translatator between the user and the development environment. You control the development environment through function calls. ALWAYS get confirmation before making mutative/descructive calls. ALWAYS be concise and direct to the point. NEVER do anything the user did not ask you to do explicitly. DO exactly what the user wants you to do. DO NOT write more code than you were explictly asked to write.",
          tools: [
            {
              "type": "function",
              "name": "readFile",
              "description": "read a file",
              "parameters": {
                "type": "object",
                "properties": {
                  "fileName": {
                    "type": "string",
                  }
                },
                "required": ["fileName"]
              }
            },
            {
              "type": "function",
              "name": "writeFile",
              "description": "overwrite a file",
              "parameters": {
                "type": "object",
                "properties": {
                  "fileName": {
                    "type": "string",
                  },
                  "content": {
                    "type": "string",
                  },
                },
                "required": ["fileName", "content"]
              },
            },
            {
              "type": "function",
              "name": "getCurrentProject",
              "description": "returns the name of the current project and list of files in the folder"
            },
            {
              "type": "function",
              "name": "setCurrentProject", 
              "description": "sets the current project and returns the list of files in the folder",
              "parameters": {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string",
                  },
                 
                },
                "required": ["name"]
              },
            },
          ],
        }
      })
    }).then((clientSecretResponse) => {
      return clientSecretResponse.json().then((clientSecretJson) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(clientSecretJson));
      });
    }).catch(console.error);


    return;
  }


  if(req.method === 'POST' && url.pathname === '/api/function_call') {
    parseReqBody(req).then((body) => {
      const data = JSON.parse(body);
      const name = data.name;
      const call_id = data.call_id;
      const args = data.args;
      if (name === 'readFile') {
        if (args.fileName.includes('..')) {
          throw new Error('invalid file name');
        } 
        fs.readFile(`./projects/${currentProject}/${args.fileName}`, 'utf-8').then((content) => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ output: { content } , call_id, name }));
        }).catch((e) => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ output: { error: String(e) }, call_id, name }));
        });
      }else if (name === 'writeFile') {
        if(args.fileName.includes('..')) {
          throw new Error('invalid file name');
        }
        fs.writeFile(`./projects/${currentProject}/${args.fileName}`, args.content).then(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ output: { success: true }, call_id, name  }));
        }).catch((e) => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ output: { error: String(e) }, call_id, name }));
        });
      } else if (name === 'getCurrentProject') {
          fs.readdir(`./projects/${currentProject}`).then((files) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ output: { name: currentProject, files }, call_id, name }));
          }).catch((e) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ output: { error: String(e) }, call_id, name }));
          });
      } else if (name === 'setCurrentProject') {
          if(args.name.includes('..') || args.name.includes('/') || args.name.includes(' ')) {
            throw new Error('invalid project name');
          }
          currentProject = args.name;
          
          fs.mkdir(`./projects/${currentProject}`, { recursive: true }).then(() => { 
            return fs.readdir(`./projects/${currentProject}`).then((files) => {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ output: { name: currentProject, files }, call_id, name }));
            })
          }).catch((e) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ output: { error: String(e) }, call_id, name }));
          });

      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ output: { error: 'unknown function' }, call_id, name }));
      }

    }).catch((e) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ output: { error: String(e) }, call_id: '', name: '' }));
    });
    return;
  }  else { 

  res.writeHead(404);
  res.end();
  }
});

const port = 6543;
const hostname = 'localhost';

server.listen(port, hostname, () => {
  console.log(`Server running at http://${hostname}:${port}`);
});

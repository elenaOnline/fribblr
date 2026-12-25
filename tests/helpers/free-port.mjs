// A new config starts at the default port, which a fribblr on this computer may be using. Gives a test's config a port
// that is free now; its port mode stays automatic.
import net from 'node:net';
import {readFile,writeFile} from 'node:fs/promises';

export async function useFreePort(configPath){
  const probe=net.createServer();
  const port=await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',()=>resolve(probe.address().port));});
  await new Promise(resolve=>probe.close(resolve));
  await writeFile(configPath,`${JSON.stringify({...JSON.parse(await readFile(configPath,'utf8')),port},null,2)}\n`);
  return port;
}

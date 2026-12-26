const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

const root=path.resolve(__dirname,'../..');
const game=path.join(root,'game');
const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8'});

function buildQrPreview(outputParent=path.join(root,'.v39-preview')){
  const parent=path.resolve(outputParent);
  const relative=path.relative(game,parent);
  if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))){
    throw new Error('验收工程的输出目录必须在正式 game 目录之外。');
  }
  const tracked=git(['ls-files','-z','--','game']).split('\0').filter(Boolean);
  const runtime=tracked.filter(file=>
    !['game/AGENTS.md','game/game.js','game/project.config.json'].includes(file)&&
    !file.startsWith('game/open-data/')&&
    !file.endsWith('/project.private.config.json'));
  const config=JSON.parse(git(['show','HEAD:game/project.config.json']).replace(/^\uFEFF/,''));
  Object.assign(config,{
    appid:'touristappid',
    isGameTourist:true,
    projectname:'水渠大作战·V39扫码验收',
    description:'V39 开场扫码验收专用，测试存档仅保存在内存',
  });
  fs.mkdirSync(parent,{recursive:true});
  const output=fs.mkdtempSync(path.join(parent,'canal-v39-qr-'));
  for(const file of runtime){
    const target=path.join(output,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(path.join(root,file),target);
  }
  const previewGame=path.join(output,'game');
  fs.copyFileSync(path.join(__dirname,'preview-entry.js'),path.join(previewGame,'game.js'));
  const manifestFile=path.join(previewGame,'game.json');
  const manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
  delete manifest.openDataContext;
  fs.writeFileSync(manifestFile,JSON.stringify(manifest,null,2)+'\n');
  fs.writeFileSync(path.join(previewGame,'project.config.json'),JSON.stringify(config,null,2)+'\n');
  fs.copyFileSync(path.join(root,'docs','v39-扫码验收.md'),path.join(output,'扫码验收说明.md'));
  return previewGame;
}

if(require.main===module){
  try{
    console.log(buildQrPreview(process.argv[2]));
  }catch(error){
    console.error(error.message);
    process.exitCode=1;
  }
}

module.exports={buildQrPreview};

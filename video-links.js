// Save YouTube as a playable link, alongside directly playable video files.
function youtubeLink(value){
 try{
  const url=new URL(value);
  if(!['https:','http:'].includes(url.protocol))return '';
  const host=url.hostname.toLowerCase(),parts=url.pathname.split('/').filter(Boolean);
  let id;
  if(host==='youtu.be')id=parts[0];
  else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com'].includes(host)){
   id=parts[0]==='watch'?url.searchParams.get('v'):
    ['shorts','embed','live'].includes(parts[0])?parts[1]:'';
  }
  if(!/^[\w-]{11}$/.test(id||''))return '';
  const result=new URL('https://www.youtube.com/watch');result.searchParams.set('v',id);
  const time=url.searchParams.get('t')||url.searchParams.get('start')||new URLSearchParams(url.hash.slice(1)).get('t');
  if(time)result.searchParams.set('t',time);
  return result.href;
 }catch{return ''}
}

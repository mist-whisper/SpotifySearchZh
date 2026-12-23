const fs=require('fs');
const src=fs.readFileSync('/home/hatch/workspace/spotify-search-zh/spot-search-zh-resp.js','utf8');
global.$persistentStore={read:()=>null,write:()=>{}};
const titles=[
"Symphony No. 9 in E Minor, Op. 95, B. 178: IV. Allegro con fuoco",
"Serenade for Strings in E Major, Op. 22",
"Piano Sonata No. 14 in C-sharp Minor, Op. 27 No. 2",
"Piano Concerto No. 5 in E-flat Major, Op. 73",
"Violin Concerto No. 5 in A Major, K. 219",
"The Four Seasons, Concerto No. 4 in F Minor, RV 297",
"Bagatelle in A Minor, WoO 59",
"Dvořák: Rusalka, Op. 114",
"Best of 周杰伦","Bohemian Rhapsody"];
global.$response={body:new TextEncoder().encode(JSON.stringify({t:titles}))};
global.$done=o=>console.log(new TextDecoder().decode(o.body));
eval(src);

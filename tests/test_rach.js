const fs=require('fs');
const src=fs.readFileSync('/home/hatch/workspace/spotify-search-zh/spot-search-zh-resp.js','utf8');
global.$persistentStore={read:()=>null,write:()=>{}};
const titles=["Piano Concerto No. 2 in C Minor, Op. 18: I. Moderato","8 Humoresques, Op. 101, B. 187: No. 7 in G-Flat Major","4 Romantic Pieces, Op. 75, B. 150","Vocalise, Op. 34, No. 14","Prélude in C-Sharp Minor, Op. 3, No. 2","Rhapsody on a Theme of Paganini, Op. 43"];
global.$response={body:new TextEncoder().encode(JSON.stringify({t:titles}))};
global.$done=o=>console.log(new TextDecoder().decode(o.body));
eval(src);

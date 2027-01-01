// Suggestions never authorize a price, a match or an installation.
export function modelHints(rows:{m:string,title:string}[],query:string){
  const q=query.trim().toUpperCase()
  if(!/^(?=.*[0-9])(?=.*[A-Z])[A-Z0-9/-]{6,40}$/.test(q))return []
  const hits:string[]=[]
  for(const row of rows){
    if(row.m!=='finder')continue
    const v=row.title.toUpperCase()
    if(v===q)return []
    if(v.length!==q.length||!v.startsWith(q.slice(0,2)))continue
    let diff=0
    for(let i=2;i<v.length&&diff<2;i++)if(q[i]!==v[i])diff++
    if(diff===1&&hits.length<4&&!hits.includes(row.title))hits.push(row.title)
  }
  return hits
}

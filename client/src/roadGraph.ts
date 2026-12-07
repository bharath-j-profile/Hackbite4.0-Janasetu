export type Point={id:string;x:number;y:number;type:'home'|'school'|'hospital'|'hall'|'park'|'library'|'junction'};
export type Road={id:string;from:string;to:string;distance:number;minutes:number;name:string;path:string};

// Fictional neighborhood graph, proportioned to the supplied Community Street Map.
// Coordinates use a 1400 × 720 viewBox; distances and times are demo estimates.
export const points:Point[]=[
 {id:'west',x:140,y:200,type:'junction'},{id:'home',x:500,y:90,type:'home'},
 {id:'student1',x:665,y:90,type:'home'},{id:'student2',x:665,y:145,type:'home'},
 {id:'center',x:590,y:200,type:'junction'},{id:'south',x:590,y:498,type:'junction'},
 {id:'westSouth',x:140,y:498,type:'junction'},{id:'school',x:315,y:498,type:'school'},
 {id:'hospital',x:325,y:498,type:'hospital'},{id:'east',x:1030,y:200,type:'junction'},
 {id:'eastMid',x:1030,y:295,type:'junction'},{id:'eastRight',x:1390,y:295,type:'junction'},
 {id:'hall',x:1030,y:105,type:'hall'},{id:'park',x:720,y:480,type:'park'},
 {id:'parkSW',x:635,y:480,type:'junction'},{id:'parkSE',x:875,y:480,type:'junction'},
 {id:'parkNE',x:875,y:270,type:'junction'},{id:'library',x:1200,y:295,type:'library'},
 {id:'deadend',x:590,y:50,type:'junction'},{id:'lowerEast',x:940,y:498,type:'junction'},
];

export const roads:Road[]=[
 {id:'r1',from:'west',to:'center',distance:1.2,minutes:3,name:'West Cross Street',path:'M 140 200 H 590'},
 {id:'r2',from:'center',to:'east',distance:1.4,minutes:4,name:'Community Main Road',path:'M 590 200 H 1030'},
 {id:'r3',from:'home',to:'center',distance:.7,minutes:2,name:'Lane 1',path:'M 500 90 H 590 V 200'},
 {id:'r4',from:'center',to:'student1',distance:.8,minutes:2,name:'Lane 2',path:'M 590 200 V 90 H 665'},
 {id:'r5',from:'westSouth',to:'school',distance:.6,minutes:2,name:'School Link',path:'M 140 498 H 315'},
 {id:'r6',from:'center',to:'south',distance:1.1,minutes:3,name:'North–South Road',path:'M 590 200 V 498'},
 {id:'r7',from:'south',to:'hospital',distance:.5,minutes:2,name:'Clinic Road',path:'M 590 498 H 325'},
 {id:'r8',from:'east',to:'eastMid',distance:.6,minutes:2,name:'East Link',path:'M 1030 200 V 295'},
 {id:'r9',from:'east',to:'hall',distance:.7,minutes:2,name:'Hall Lane',path:'M 1030 200 V 105'},
 {id:'r10',from:'center',to:'student2',distance:.9,minutes:2,name:'South Lane',path:'M 590 200 V 145 H 665'},
 {id:'r11',from:'south',to:'park',distance:1.1,minutes:3,name:'Park Road',path:'M 590 498 H 720 V 480'},
 {id:'r12',from:'eastMid',to:'library',distance:1.2,minutes:3,name:'Library Lane',path:'M 1030 295 H 1200'},
 {id:'r13',from:'park',to:'parkSW',distance:.4,minutes:1,name:'Garden Walk',path:'M 720 480 H 635'},
 {id:'r14',from:'center',to:'deadend',distance:.3,minutes:1,name:'Dead-End Road',path:'M 590 200 V 50'},
 {id:'r15',from:'parkSW',to:'parkSE',distance:.8,minutes:2,name:'Park South Walk',path:'M 635 480 H 875'},
 {id:'r16',from:'parkSE',to:'parkNE',distance:.4,minutes:1,name:'Park East Walk',path:'M 875 480 V 270'},
 {id:'r17',from:'parkNE',to:'eastMid',distance:.4,minutes:1,name:'Eastern Park Link',path:'M 875 270 H 1030 V 295'},
 {id:'r18',from:'south',to:'lowerEast',distance:.9,minutes:3,name:'South-East Connector',path:'M 590 498 H 940'},
 {id:'r19',from:'lowerEast',to:'eastMid',distance:.8,minutes:2,name:'Eastern Bypass',path:'M 940 498 V 320 H 1030 V 295'},
 {id:'r20',from:'eastMid',to:'eastRight',distance:.9,minutes:3,name:'Eastern Main Road',path:'M 1030 295 H 1390'},
 {id:'r21',from:'westSouth',to:'south',distance:1.3,minutes:4,name:'School Cross Street',path:'M 140 498 H 590'},
];

export function shortestRoute(start:string,end:string,closed:Set<string>,partial:Set<string>=new Set()){
 const dist=new Map<string,number>(points.map(p=>[p.id,Infinity])),prev=new Map<string,{node:string;road:string}>(),visited=new Set<string>();
 if(!dist.has(start)||!dist.has(end))return null;
 dist.set(start,0);
 while(true){let current:string|undefined;let best=Infinity;for(const [id,d] of dist)if(!visited.has(id)&&d<best){best=d;current=id;}if(!current||current===end)break;visited.add(current);
  for(const road of roads){if(closed.has(road.id))continue;const next=road.from===current?road.to:road.to===current?road.from:null;if(!next)continue;const weight=road.distance*(partial.has(road.id)?2:1);if(best+weight<(dist.get(next)??Infinity)){dist.set(next,best+weight);prev.set(next,{node:current,road:road.id});}}
 }
 if(!Number.isFinite(dist.get(end)))return null;const nodes=[end],edges:string[]=[];let at=end;while(at!==start){const p=prev.get(at);if(!p)return null;edges.unshift(p.road);nodes.unshift(p.node);at=p.node;}return {nodes,edges,distanceKm:Number(dist.get(end)!.toFixed(1)),minutes:Math.round(edges.reduce((sum,id)=>sum+roads.find(r=>r.id===id)!.minutes*(partial.has(id)?2:1),0))};
}

export function routeDirectionArrows(nodes:string[],edges:string[]){
 const arrows:{edge:string;x:number;y:number;angle:number}[]=[];
 edges.forEach((id,index)=>{const road=roads.find(r=>r.id===id);if(!road)return;const tokens=road.path.match(/[MHV]|-?\d+(?:\.\d+)?/g)??[];let x=0,y=0;const pts:{x:number;y:number}[]=[];for(let i=0;i<tokens.length;){const command=tokens[i++];if(command==='M'){x=Number(tokens[i++]);y=Number(tokens[i++]);pts.push({x,y});}else if(command==='H'){x=Number(tokens[i++]);pts.push({x,y});}else if(command==='V'){y=Number(tokens[i++]);pts.push({x,y});}}if(nodes[index]===road.to)pts.reverse();const lengths=pts.slice(1).map((p,i)=>Math.hypot(p.x-pts[i].x,p.y-pts[i].y));const total=lengths.reduce((a,b)=>a+b,0);let remaining=total/2;for(let i=0;i<lengths.length;i++){const len=lengths[i];if(!len)continue;if(remaining<=len){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dy=b.y-a.y,ux=dx/len,uy=dy/len;arrows.push({edge:id,x:a.x+ux*remaining+uy*7,y:a.y+uy*remaining-ux*7,angle:Math.atan2(dy,dx)*180/Math.PI});break;}remaining-=len;}});return arrows;
}

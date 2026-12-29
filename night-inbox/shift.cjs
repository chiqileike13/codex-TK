'use strict'
const modern=day=>day>='2026-12-21'
function keysFor(day){
 const step=modern(day)?10:30
 return Array.from({length:modern(day)?79:25},(_,i)=>{
 const n=(1200+i*step)%1440
 return String(Math.floor(n/60)).padStart(2,'0')+String(n%60).padStart(2,'0')
 })
}
module.exports={keysFor,modern}

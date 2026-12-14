/* Planet War: battle state
   Everything that changes while a battle plays. Reset by reset() in battle.js. */

let ships,shots=[],smoke=[],booms,debris,tick=0,state,owner,round,R,seed=1,shake=0,timers=[];

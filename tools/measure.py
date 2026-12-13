# usage: python3 tools/measure.py <diffs comma> <nseeds> <orders>   (needs the game served at localhost:8123)
import asyncio, sys, statistics, os
from playwright.async_api import async_playwright
SOL=open(os.path.join(os.path.dirname(__file__),'layout-solver.js')).read()
W=[(3,2,4,0),(1,1,1,0),(3,2,4,1),(1,1,1,1)]
diffs=sys.argv[1].split(','); nseeds=int(sys.argv[2]); ORD=int(sys.argv[3])
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=await b.new_page(); await pg.goto('http://localhost:8123/'); await pg.wait_for_timeout(400)
    for diff in diffs:
      best=[]
      for i in range(nseeds):
        seed=int(f"2027{1+i//28:02d}{1+i%28:02d}")
        res=[]
        offs=[(0,0)]+[(dx,dy) for dx in range(-4,5) for dy in range(-6,3) if (dx,dy)!=(0,0) and abs(dx)+abs(dy)<=6]
        for (ox,oy) in offs:
         for mx in (0,1):
          for rot in range(4):
            for order in range(ORD):
             for (wr,wo,wc,cl) in W:
              r=await pg.evaluate(f'({SOL})', {'seed':seed,'diff':diff,'mx':mx,'order':order,'rot':rot,'ox':ox,'oy':oy,'wr':wr,'wo':wo,'wc':wc,'coalLast':cl})
              if r.get('why','').startswith(('template','hub','exit')): break
              if r['ok']: res.append((r['count'],r['time']))
        best.append((seed,)+(min(res) if res else (None,None)))
      cs=[x[1] for x in best if x[1]]
      print(diff,'solved',len(cs),'/',len(best),'min',min(cs) if cs else '-','median',statistics.median(cs) if cs else '-','max',max(cs) if cs else '-', flush=True)
      print(' per-seed',[(x[0]%10000,x[1],x[2]) for x in best], flush=True)
    await b.close()
asyncio.run(main())

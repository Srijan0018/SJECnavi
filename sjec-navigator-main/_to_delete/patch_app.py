import sys
p='js/app.js'; raw=open(p,'rb').read().decode('utf8'); crlf='\r\n' in raw
s=raw.replace('\r\n','\n')
if 'const inInt = (o)' in s: print('already patched'); sys.exit(0)
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:70],s.count(a)); s=s.replace(a,b)
rep("  function buildFloors() {\n","  function buildFloors() {\n    // blocks drawn with detailed cutaway interiors (block.interior in the data) while the rest keep the block view\n    const INT = !B.blocks || B.interior !== false ? null : new Set(B.blocks.filter((bk) => bk.indoor && bk.interior).map((bk) => bk.id));\n    const inInt = (o) => !!(INT && INT.size && INT.has(o.block));\n")
rep("mat(B.blocks && window.Interior && B.interior !== false ? 0xe8dfd1 : slabColor, 1, fi, 'slab', bid)","mat(B.blocks && window.Interior && (B.interior !== false || (INT && INT.has(bid))) ? 0xe8dfd1 : slabColor, 1, fi, 'slab', bid)")
rep("""        return;
      }
      // rooms modelled from photos of the real building (js/room-models.js)""","""        return;
      }
      if (window.Interior && INT && INT.size) {
        window.Interior.buildFloor({
          B: Object.assign({}, B, { connectors: B.connectors.filter(inInt) }), F: Object.assign({}, F, { rooms: F.rooms.filter(inInt) }), fi, grp, mat, CX, CY, typeColor,
          registerMaterial: (m, floor, kind, block) => { mats.push({ m, base: 1, fi: floor, kind, block }); },
        });
      }
      // rooms modelled from photos of the real building (js/room-models.js)""")
rep("F.rooms.filter(RM.has).forEach((rm) => RM.drawRoom(rm, ctx));","F.rooms.filter((rm) => RM.has(rm) && !inInt(rm)).forEach((rm) => RM.drawRoom(rm, ctx));")
rep("const blocks = F.rooms.filter((rm) => !RM || !RM.has(rm)).map(","const blocks = F.rooms.filter((rm) => (!RM || !RM.has(rm)) && !inInt(rm)).map(")
rep(".concat(B.connectors.filter((c) => !c.floors || c.floors.indexOf(F.code) >= 0).map((c) =>",".concat(B.connectors.filter((c) => (!c.floors || c.floors.indexOf(F.code) >= 0) && !inInt(c)).map((c) =>")
if crlf: s=s.replace('\n','\r\n')
open(p,'wb').write(s.encode('utf8')); print('patched', 'crlf' if crlf else 'lf')

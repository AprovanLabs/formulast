import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

describe('chart from data', () => {
  it('handles constant columns', () => {
    const flatX = run(formula, { data: 'x,y\n2,1\n2,5\n2,9', kind: 'scatter' });
    expect([flatX.slope, flatX.correlation]).toEqual([null, null]);
    const flatY = run(formula, { data: 'x,y\n1,0.1\n2,0.1\n3,0.1', kind: 'scatter' });
    expect(flatY.slope).toBe(0);
    expect(flatY.correlation).toBeNull();
    for (const kind of ['bar', 'line', 'area'])
      expect(run(formula, { data: 'a,0\nb,0\nc,0', kind }).highest).toBe(0);
  });

  it('reads a single column and tab-separated data', () => {
    expect(run(formula, { data: '3\n5\n9', kind: 'line' }).slope).toBeCloseTo(3);
    const o = run(formula, { data: 'k\tv\na\t1,500\nb\t500' });
    expect(o.total).toBe(2000);
  });

  it('sorts dates and leaves gaps', () => {
    const o = run(formula, {
      data: 'd,v,w\n2027-01-11,30,1\n2027-01-01,10,1\n2027-01-05,,2',
      kind: 'line',
    });
    expect(o.plotted.rows[0][0]).toBe('2027-01-01');
    expect(o.plotted.rows[1][1]).toBeNull();
    expect(o.slope).toBeCloseTo(2);
  });

  it.each([1e-8, 1, 1e10])('fits at scale %d', (k) => {
    const data = [1, 2, 3, 4].map((x) => `${x * k},${(3 * x + 2) * k}`).join('\n');
    const o = run(formula, { data, kind: 'scatter' });
    expect(o.slope).toBeCloseTo(3, 9);
    expect(o.trends[0].intercept / (2 * k)).toBeCloseTo(1, 9);
  });

  it('chooses columns and renames duplicates', () => {
    const o = run(formula, { data: 'k,v,v,note\na,1,2,hi\nb,3,4,yo', yColumns: 'v (2)' });
    expect(o.total).toBe(6);
    expect(run(formula, { data: 'k,v,note\na,1,hi\nb,3,yo' }).notes).toContain('note');
    expect(run(formula, { data: '1,10\n2,20', xColumn: '2', yColumns: '1' }).total).toBe(3);
  });

  it('stacks negative bars and sorts them', () => {
    const o = run(formula, { data: 'k,a,b\nx,-5,1\ny,4,4', stacked: true, order: 'high' });
    expect(o.plotted.rows[0][0]).toBe('y');
    expect(o.total).toBe(4);
  });

  it('escapes text and accepts odd names', () => {
    const o = run(formula, {
      data: '__proto__,<constructor>\n<b>&,1\nconstructor,2',
      title: '<t>',
    });
    expect(o.series[0].name).toBe('<constructor>');
    expect(o.svg).toContain('&lt;b&gt;&amp;');
    expect(o.svg).not.toMatch(/<(b|t|constructor)>/);
  });

  it('refuses unusable input', () => {
    expect(refusal(formula, { data: 'k,v\na,1', kind: 'line' })).toContain('two rows');
    expect(refusal(formula, { data: '1\n2\n3', kind: 'scatter' })).toContain('two columns');
    expect(refusal(formula, { data: 'k,v\na,1\nb,x', yColumns: 'v' })).toContain('row 2');
    expect(refusal(formula, { data: 'x,y\n0,1\n1,2', kind: 'scatter', logX: true })).toContain(
      'above zero',
    );
    const big = Array.from({ length: 900 }, (_, i) => `${i},${i}`).join('\n');
    expect(refusal(formula, { data: big })).toContain('800');
  });

  it('takes only plausible years as headings', () => {
    const data = run(formula, { data: 'Rent,1500,1600\nFood,600,700\nFun,300,200' });
    expect(data.total).toBe(4900);
    expect(data.notes).toContain('First row');
    const far = run(formula, { data: 'Rent,2000,2040\nFood,600,700' });
    expect(far.total).toBe(5340);
    expect(far.notes).toContain('First row');
    expect(run(formula, { data: 'Rent,2000\nFood,600' }).total).toBe(2600);
    const one = run(formula, { data: 'Country,2026\nUS,300\nUK,60' });
    expect(one.total).toBe(360);
    expect(one.series[0].name).toBe('2026');
    expect(one.notes).toContain('year headings');
    expect(run(formula, { data: 'Widget,2025,2026\nA,3,4\nB,5,6' }).total).toBe(18);
    expect(run(formula, { data: 'Rent,1999\nFood,600' }).total).toBe(2599);
    expect(run(formula, { data: 'Country,2026\nUS,300', header: 'values' }).total).toBe(2326);
  });

  it('rejoins unquoted thousands commas or refuses', () => {
    const o = run(formula, { data: 'Team,Spend\nDesign,$1,200\nOps,$3,400\nLegal,$500' });
    expect(o.total).toBe(5100);
    expect(o.series).toHaveLength(1);
    expect(o.highestAt).toBe('Ops');
    expect(o.notes).toContain('2 rows');
    expect(run(formula, { data: 'Team,Spend\nA,1,200,000\nB,5,' }).total).toBe(1200005);
    expect(refusal(formula, { data: 'k,a,b\nx,1,200,300\ny,1,2' })).toContain('quotes');
    expect(refusal(formula, { data: 'k,a\nx,1,2\ny,3' })).toContain('header has 2');
  });

  it('reads uneven and widely spaced year headings', () => {
    const o = run(formula, { data: 'Country,2019,2022,2023\nUS,300,320,330\nUK,60,65,66' });
    expect(o.total).toBe(1141);
    expect(o.plotted.columns).toEqual(['Country', '2019', '2022', '2023']);
    expect(run(formula, { data: 'Country,2000,2020\nUS,300,320\nUK,60,65' }).total).toBe(745);
    expect(run(formula, { data: 'Country,2025,2010,1990\nUS,1,2,3' }).total).toBe(6);
    const stray = run(formula, { data: 'Country,2024,2025\nUS,300,320\nUK,TBD,65\nFR,1,2' });
    expect(stray.total).toBe(387);
    expect(stray.series[0].name).toBe('2025');
    const unclear = 'Nation,2019,2022,2023\nUS,300,320,330\nUK,60,65,66';
    expect(run(formula, { data: unclear }).notes).toContain('First row');
    expect(run(formula, { data: unclear, header: 'names' }).total).toBe(1141);
  });

  it('keeps separate columns apart when there is no header', () => {
    for (const header of ['auto', 'values']) {
      const total = (data: string) => run(formula, { data, header }).total;
      expect(total('Apples,$5,120\nPears,$3,80')).toBe(208);
      expect(total('Apples,"$5",120\nPears,"$3",80')).toBe(208);
      expect(total('Jan,50,120\nFeb,60,130\nMar,70,')).toBe(430);
      expect(total('Jan,50,120\nFeb,60,130\nMar,70')).toBe(430);
    }
  });

  it('reads tables whose row names have no heading', () => {
    const o = run(formula, { data: '"height","weight"\n"1",170,65\n"2",180,80' });
    expect(o.total).toBe(495);
    expect(o.series.map((s: any) => s.name)).toEqual(['height', 'weight']);
    expect(run(formula, { data: 'mpg,cyl\nMazda,21,6\nDatsun,22,4' }).total).toBe(53);
  });

  it('reads decimal commas in semicolon files', () => {
    expect(run(formula, { data: 'Item\tPrice\tTags\nA\t1,250\t10,20\nB\t3,500\tx' }).total).toBe(
      4750,
    );
    expect(run(formula, { data: 'Item;Weight\nA;1,250\nB;0,750' }).total).toBeCloseTo(2);
    expect(run(formula, { data: 'Item;Weight\nA;1,250\nB;2,500' }).total).toBeCloseTo(3.75);
    expect(run(formula, { data: '1,5;2,5\n2;4' }).total).toBeCloseTo(6.5);
    expect(run(formula, { data: 'k;v\na;1.234,5\nb;0,5' }).total).toBeCloseTo(1235);
    expect(run(formula, { data: 'k;v\na;1.125\nb;2' }).total).toBeCloseTo(3.125);
    expect(run(formula, { data: 'k\tv\na\t1,5\nb\t2,250' }).total).toBeCloseTo(3.75);
    expect(refusal(formula, { data: 'k,v\na,"0,750"\nb,1' })).toContain('0,750');
  });

  it('treats spreadsheet missing markers as gaps and names stray cells', () => {
    const o = run(formula, { data: 'Month,Sales,Costs\nJan,10,5\nFeb,12,6\nMar,#N/A,7' });
    expect(o.total).toBe(40);
    expect(o.plotted.rows[2][1]).toBeNull();
    for (const gap of ['–', '--', 'None', '<NA>', '#DIV/0!', 'NaN', 'n/a'])
      expect(run(formula, { data: `k,v\na,1\nb,${gap}`, yColumns: 'v' }).total).toBe(1);
    expect(run(formula, { data: 'k,v,w\na,1,1\nb,tbd,2' }).notes).toContain('"tbd" in data row 2');
    expect(refusal(formula, { data: 'k,v\na,1\nb,tbd' })).toContain('"tbd"');
    expect(run(formula, { data: 'Region,v\nNA,1\nEU,2' }).lowestAt).toBe('NA');
  });

  it('drops series whose values sit only in dropped rows', () => {
    const data = 'Month,Sales,Costs\nJan,10,\nFeb,12,\n,,7';
    for (const yColumns of [null, 'Sales,Costs']) {
      const o = run(formula, { data, yColumns });
      expect(o.total).toBe(22);
      expect(o.notes).toContain('Costs');
    }
    const s = run(formula, { data: 'x,a,b\n1,,5\n2,,6\n,3,', kind: 'scatter' });
    expect(s.series[0].name).toBe('b');
    expect(refusal(formula, { data, yColumns: 'Costs' })).toContain('No row');
  });

  it('keeps codes on the bottom axis as written', () => {
    const o = run(formula, { data: 'Zip,Sales\n02134,5\n10001,7' });
    expect(o.plotted.rows.map((r: unknown[]) => r[0])).toEqual(['02134', '10001']);
    expect(o.highestAt).toBe('10001');
    expect(run(formula, { data: 'Zip,Sales\n02134,5\n10001,7', kind: 'line' }).lowestAt).toBe(
      '02134',
    );
    const ids = 'Order,Sales\n1234567890123456789,5\n1234567890123456790,7';
    for (const kind of ['bar', 'line'])
      expect(run(formula, { data: ids, kind }).lowestAt).toBe('1234567890123456789');
    const s = run(formula, { data: 'id,x,y\n007,1,2\n008,2,4', kind: 'scatter' });
    expect(s.highestAt).toBe('008');
    const hours = 'Hour,V,W\n08,5,1\n09,7,3\n10,9,2';
    expect(run(formula, { data: hours, kind: 'scatter' }).series[0].name).toBe('V');
    expect(run(formula, { data: hours, kind: 'line' }).plotted.rows[0][0]).toBe(8);
    expect(run(formula, { data: hours }).plotted.rows[0][0]).toBe('08');
  });
});

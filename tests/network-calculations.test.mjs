import test from "node:test";
import assert from "node:assert/strict";
import { questions } from "../src/data/questions/index.ts";

const question = id => {
  const q = questions.find(item => item.id === id);
  assert.ok(q, "Missing historical fixture " + id);
  return q;
};
// Reference implementations are test-only; inputs are transcribed from the committed
// records and documented assumptions, not claimed to be official marking answers.
function crcLongDivision(bits, generator) {
  const dividend = [...bits].map(Number);
  const divisor = [...generator].map(Number);
  for (let i = 0; i <= dividend.length - divisor.length; i++) {
    if (dividend[i]) for (let j = 0; j < divisor.length; j++) dividend[i + j] ^= divisor[j];
  }
  return dividend.slice(-(divisor.length - 1)).join("").padStart(divisor.length - 1, "0");
}
function crcRegister(bits, generator) {
  const degree = BigInt(generator.length - 1);
  const divisor = BigInt("0b" + generator);
  let register = 0n;
  for (const bit of bits) {
    register = (register << 1n) | BigInt(bit);
    if (register & (1n << degree)) register ^= divisor;
  }
  return register.toString(2).padStart(Number(degree), "0");
}
test("CRC differential: 2013 Q4(c) and every 8-bit word for selected generators", () => {
  const q = question("2013-q4-c-iii");
  assert.match(q.question, /101000011/);
  assert.match(q.question, /1001/);
  assert.equal(crcLongDivision("101000011", "1001"), "110");
  assert.equal(crcRegister("101000011", "1001"), "110");
  assert.match(q.answer, /remainder is 110/);
  assert.equal(crcRegister("101000000", "1001"), "101");
  assert.match(q.answer, /mod 1001 = 101/);
  for (const generator of ["101", "1001", "1011", "11001"]) {
    for (let i = 0; i < 256; i++) {
      const bits = i.toString(2).padStart(8, "0");
      assert.equal(crcLongDivision(bits, generator), crcRegister(bits, generator));
      const codeword = bits + crcRegister(bits + "0".repeat(generator.length - 1), generator);
      assert.equal(crcLongDivision(codeword, generator), "0".repeat(generator.length - 1));
    }
  }
});

function fragments(total, mtu, header = 20) {
  const payload = total - header;
  const chunk = Math.floor((mtu - header) / 8) * 8;
  const parts = [];
  for (let offset = 0; offset < payload;) {
    const length = payload - offset <= mtu - header ? payload - offset : chunk;
    parts.push({ offset: offset / 8, length: length + header, mf: Number(offset + length < payload) });
    offset += length;
  }
  return parts;
}
test("IPv4 fragmentation: 2013 Q3(g) under its documented 20-byte header assumption", () => {
  const q = question("2013-q3-g");
  assert.match(q.question, /3,000 byte datagram/);
  assert.match(q.question, /MTU of 700/);
  const result = fragments(3000, 700);
  assert.equal(result.length, 5);
  assert.deepEqual(result.map(p => p.offset), [0, 85, 170, 255, 340]);
  assert.deepEqual(result.map(p => p.length), [700, 700, 700, 700, 280]);
  assert.deepEqual(result.map(p => p.mf), [1, 1, 1, 1, 0]);
  assert.match(q.answer, /5 fragments/);
  assert.ok(q.answer.includes("Offsets (8-byte units): " + result.map(p => p.offset).join(", ")));
  assert.ok(q.answer.includes("Total lengths: " + result.map(p => p.length).join(", ")));
  assert.ok(q.answer.includes("MF flag: " + result.map(p => p.mf).join(", ")));
  for (const mtu of [68, 69, 576, 700, 1500]) for (const size of [21, mtu, mtu + 1, 3000, 65535]) {
    const parts = fragments(size, mtu);
    let bytes = 0;
    for (const [i, p] of parts.entries()) {
      assert.equal(p.offset * 8, bytes);
      assert.ok(p.length <= mtu);
      bytes += p.length - 20;
      assert.equal(p.mf, Number(i !== parts.length - 1));
      if (p.mf) assert.equal((p.length - 20) % 8, 0);
    }
    assert.equal(bytes, size - 20);
  }
});
function cidr(value) {
  const [address, rawPrefix] = value.split("/");
  const prefix = Number(rawPrefix);
  const start = address.split(".").reduce((n, octet) => n * 256 + Number(octet), 0);
  const size = 2 ** (32 - prefix);
  return { start, end: start + size - 1, prefix, usable: size - 2, aligned: start % size === 0 };
}
test("CIDR: 2013 Q3(e) allocation and 2015 Q4(c) host/subnet capacity", () => {
  const q = question("2013-q3-e");
  const blocks = [...q.answer.matchAll(/223\.1\.17\.\d+\/\d+/g)].map(m => cidr(m[0]));
  const parent = cidr("223.1.17.0/24");
  assert.equal(blocks.length, 3);
  for (const [i, block] of blocks.entries()) {
    assert.ok(block.aligned && block.start >= parent.start && block.end <= parent.end);
    assert.ok(block.usable >= [125, 60, 60][i]);
    for (const other of blocks.slice(i + 1)) assert.ok(block.end < other.start || other.end < block.start);
  }
  const sub = question("2015-q4-c");
  assert.match(sub.question, /115\.64\.4\.0\/22/);
  const h = Array.from({ length: 32 }, (_, i) => i).find(h => 2 ** h - 2 >= 60);
  const prefix = 32 - h;
  assert.equal(h, 6);
  assert.equal(prefix, 26);
  assert.equal(2 ** (prefix - 22), 16);
  assert.match(sub.answer, /62 usable host addresses/);
  assert.match(sub.answer, /16 such \/26 subnets/);
});
function shortestPaths(nodes, edges, start) {
  const dist = new Map(nodes.map(n => [n, n === start ? 0 : Infinity]));
  const pending = new Set(nodes);
  while (pending.size) {
    const node = [...pending].reduce((best, n) => dist.get(n) < dist.get(best) ? n : best);
    pending.delete(node);
    for (const [a, b, cost] of edges) {
      const neighbor = a === node ? b : b === node ? a : undefined;
      if (pending.has(neighbor)) dist.set(neighbor, Math.min(dist.get(neighbor), dist.get(node) + cost));
    }
  }
  return nodes.map(n => dist.get(n));
}
function bellmanFord(nodes, edges, start) {
  let dist = nodes.map(n => n === start ? 0 : Infinity);
  for (let round = 1; round < nodes.length; round++) {
    const next = [...dist];
    for (const [a,b,cost] of edges) {
      const i = nodes.indexOf(a), j = nodes.indexOf(b);
      next[j] = Math.min(next[j], dist[i] + cost);
      next[i] = Math.min(next[i], dist[j] + cost);
    }
    dist = next;
  }
  return dist;
}
test("Routing: Dijkstra versus Bellman–Ford on 2015 Q3(a) and generated graphs", () => {
  const q = question("2015-q3-a");
  const nodes = ["A","B","C","D","E"];
  const edges = [["A","B",2],["A","C",1],["B","C",2],["B","D",2],["D","E",3],["A","E",8]];
  assert.equal(q.requiresFigure, true);
  for (const [a,b,cost] of edges) assert.ok(q.figureDescription.includes(a + "–" + b + " " + cost), "Review transcribed edge " + a + b);
  assert.deepEqual(shortestPaths(nodes, edges, "A"), [0,2,1,4,7]);
  assert.deepEqual(bellmanFord(nodes, edges, "A"), [0,2,1,4,7]);
  assert.match(q.answer, /D → B, cost 4/);
  assert.match(q.answer, /E → B, cost 7/);
  for (let seed = 0; seed < 64; seed++) {
    const graph = edges.filter((_, i) => seed & (1 << i)).map(([a,b,w],i) => [a,b,(w + seed + i) % 9]);
    for (const start of nodes) assert.deepEqual(shortestPaths(nodes, graph, start), bellmanFord(nodes, graph, start));
  }
});

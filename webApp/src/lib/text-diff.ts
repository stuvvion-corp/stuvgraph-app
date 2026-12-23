export type DiffPart = { text: string; kind: 'same' | 'added' | 'removed' };

/** Diferencia por palabras entre dos textos (subsecuencia común más larga). */
export function diffWords(before: string, after: string): DiffPart[] {
    const a = before.split(/(\s+)/).filter(Boolean);
    const b = after.split(/(\s+)/).filter(Boolean);
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let end = 0;
    while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const midA = a.slice(start, a.length - end);
    const midB = b.slice(start, b.length - end);

    const out: DiffPart[] = [];
    const push = (text: string, kind: DiffPart['kind']) => {
        const last = out[out.length - 1];
        if (last?.kind === kind) last.text += text; else if (text) out.push({ text, kind });
    };
    push(a.slice(0, start).join(''), 'same');
    // Con textos muy distintos y largos la tabla sería enorme: se muestran como sustitución completa.
    if (midA.length * midB.length > 4_000_000) {
        push(midA.join(''), 'removed'); push(midB.join(''), 'added');
    } else {
        const w = midB.length + 1;
        const lcs = new Uint32Array((midA.length + 1) * w);
        for (let i = midA.length - 1; i >= 0; i--) {
            for (let j = midB.length - 1; j >= 0; j--) {
                lcs[i * w + j] = midA[i] === midB[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
            }
        }
        let i = 0; let j = 0;
        while (i < midA.length && j < midB.length) {
            if (midA[i] === midB[j]) { push(midA[i], 'same'); i++; j++; }
            else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) push(midA[i++], 'removed');
            else push(midB[j++], 'added');
        }
        push(midA.slice(i).join(''), 'removed'); push(midB.slice(j).join(''), 'added');
    }
    push(a.slice(a.length - end).join(''), 'same');
    return out;
}

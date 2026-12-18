(function () {
    var CACHE_KEY = 'openalex_citations_v1';
    var CACHE_TTL_MS = 6 * 60 * 60 * 1000;

    function normalizeDoi(raw) {
        if (!raw) return '';
        return String(raw).trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase();
    }

    function parsePublicationsData() {
        var el = document.getElementById('site-publications-data');
        if (!el) return [];
        try {
            var list = JSON.parse(el.textContent || '[]');
            if (!Array.isArray(list)) return [];
            return list.map(function (item) {
                var years = {};
                if (item.years && typeof item.years === 'object') {
                    Object.keys(item.years).forEach(function (y) {
                        var val = parseInt(item.years[y], 10);
                        if (!isNaN(val) && val > 0) {
                            years[String(y)] = val;
                        }
                    });
                }
                return {
                    doi: normalizeDoi(item.doi),
                    citations: Math.max(0, parseInt(item.citations, 10) || 0),
                    years: years,
                    openalexUrl: item.openalexUrl || ''
                };
            });
        } catch (e) {
            return [];
        }
    }

    function computeStats(pubs) {
        var counts = [];
        var total = 0;
        var i10 = 0;
        var byYear = {};

        pubs.forEach(function (p) {
            var c = Math.max(0, parseInt(p.citations, 10) || 0);
            counts.push(c);
            total += c;
            if (c >= 10) i10 += 1;
            if (p.years && typeof p.years === 'object') {
                Object.keys(p.years).forEach(function (y) {
                    var yc = parseInt(p.years[y], 10) || 0;
                    if (yc > 0) {
                        byYear[y] = (byYear[y] || 0) + yc;
                    }
                });
            }
        });

        counts.sort(function (a, b) { return b - a; });
        var hIndex = 0;
        for (var i = 0; i < counts.length; i += 1) {
            if (counts[i] >= i + 1) {
                hIndex = i + 1;
            } else {
                break;
            }
        }

        return {
            total: total,
            hIndex: hIndex,
            i10Index: i10,
            byYear: byYear
        };
    }

    function renderCharts(byYear) {
        var containers = Array.prototype.slice.call(document.querySelectorAll('[data-citation-chart]'));
        if (!containers.length) return;

        var years = Object.keys(byYear).sort(function (a, b) { return Number(a) - Number(b); });
        if (!years.length) return;

        var maxCount = years.reduce(function (acc, y) {
            return Math.max(acc, byYear[y] || 0);
        }, 1);

        containers.forEach(function (box) {
            box.innerHTML = '';
            years.forEach(function (y) {
                var val = byYear[y] || 0;
                var pct = Math.max(12, Math.round((val / maxCount) * 100));

                var col = document.createElement('div');
                col.className = 'citation-bar-col';

                var cnt = document.createElement('div');
                cnt.className = 'citation-bar-count';
                cnt.textContent = String(val);

                var track = document.createElement('div');
                track.className = 'citation-bar-track';

                var fill = document.createElement('div');
                fill.className = 'citation-bar-fill';
                fill.style.height = pct + '%';
                fill.setAttribute('title', y + ': ' + val);

                var lbl = document.createElement('div');
                lbl.className = 'citation-bar-year';
                lbl.textContent = String(y);

                track.appendChild(fill);
                col.appendChild(cnt);
                col.appendChild(track);
                col.appendChild(lbl);
                box.appendChild(col);
            });
        });
    }

    function renderAll(pubs) {
        var stats = computeStats(pubs);

        Array.prototype.forEach.call(document.querySelectorAll('[data-metric="citations"]'), function (el) {
            el.textContent = stats.total.toLocaleString();
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-metric="h-index"]'), function (el) {
            el.textContent = String(stats.hIndex);
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-metric="i10-index"]'), function (el) {
            el.textContent = String(stats.i10Index);
        });

        renderCharts(stats.byYear);

        var byDoi = {};
        pubs.forEach(function (p) {
            if (p.doi) byDoi[p.doi] = p;
        });

        Array.prototype.forEach.call(document.querySelectorAll('[data-citation-doi]'), function (el) {
            var doi = normalizeDoi(el.getAttribute('data-citation-doi'));
            var info = byDoi[doi];
            if (!info) return;
            var numEl = el.querySelector('.citation-count-num');
            if (numEl) {
                numEl.textContent = String(info.citations);
            }
            if (info.citations > 0) {
                el.classList.remove('d-none');
            }
            if (info.openalexUrl) {
                el.setAttribute('href', info.openalexUrl);
            }
        });
    }

    function mergeRemoteResults(pubs, recordsByDoi) {
        return pubs.map(function (p) {
            var remote = p.doi ? recordsByDoi[p.doi] : null;
            if (!remote) return p;
            return {
                doi: p.doi,
                citations: typeof remote.citations === 'number' ? remote.citations : p.citations,
                years: remote.years && Object.keys(remote.years).length ? remote.years : p.years,
                openalexUrl: remote.openalexUrl || p.openalexUrl
            };
        });
    }

    function readCache(dois) {
        try {
            if (!window.localStorage) return null;
            var raw = window.localStorage.getItem(CACHE_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || !parsed.timestamp || (Date.now() - parsed.timestamp > CACHE_TTL_MS)) {
                return null;
            }
            var data = parsed.data || {};
            var hasAll = dois.every(function (d) { return Boolean(data[d]); });
            return hasAll ? data : null;
        } catch (e) {
            return null;
        }
    }

    function writeCache(data) {
        try {
            if (window.localStorage) {
                window.localStorage.setItem(CACHE_KEY, JSON.stringify({
                    timestamp: Date.now(),
                    data: data
                }));
            }
        } catch (e) {}
    }

    function fetchOpenAlexBatch(dois) {
        var chunks = [];
        for (var i = 0; i < dois.length; i += 25) {
            chunks.push(dois.slice(i, i + 25));
        }

        var map = {};
        return Promise.all(chunks.map(function (batch) {
            var filter = encodeURIComponent(batch.join('|'));
            var url = 'https://api.openalex.org/works?filter=doi:' + filter + '&per-page=25&select=doi,cited_by_count,counts_by_year,id';
            return window.fetch(url)
                .then(function (resp) { return resp.ok ? resp.json() : null; })
                .then(function (json) {
                    if (!json || !Array.isArray(json.results)) return;
                    json.results.forEach(function (work) {
                        var doi = normalizeDoi(work.doi);
                        if (!doi) return;
                        var years = {};
                        if (Array.isArray(work.counts_by_year)) {
                            work.counts_by_year.forEach(function (entry) {
                                if (entry && entry.year && typeof entry.cited_by_count === 'number' && entry.cited_by_count > 0) {
                                    years[String(entry.year)] = entry.cited_by_count;
                                }
                            });
                        }
                        map[doi] = {
                            citations: Math.max(0, parseInt(work.cited_by_count, 10) || 0),
                            years: years,
                            openalexUrl: work.id || ''
                        };
                    });
                })
                .catch(function () {});
        })).then(function () {
            return map;
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        var pubs = parsePublicationsData();
        if (!pubs.length) return;

        renderAll(pubs);

        var dois = pubs.map(function (p) { return p.doi; }).filter(Boolean);
        if (!dois.length) return;

        var cached = readCache(dois);
        if (cached) {
            renderAll(mergeRemoteResults(pubs, cached));
            return;
        }

        if (window.fetch) {
            fetchOpenAlexBatch(dois).then(function (records) {
                if (Object.keys(records).length > 0) {
                    writeCache(records);
                    renderAll(mergeRemoteResults(pubs, records));
                }
            });
        }
    });
})();

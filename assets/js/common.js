// aHR0cHM6Ly9naXRodWIuY29tL2x1b3N0MjYvYWNhZGVtaWMtaG9tZXBhZ2U=
(function () {
    function initJqueryPlugins() {
        if (!window.jQuery) return;
        var $ = window.jQuery;

        try {
            if ($.fn && typeof $.fn.Lazy === 'function') {
                var lazyLoadOptions = {
                    scrollDirection: 'vertical',
                    effect: 'fadeIn',
                    effectTime: 300,
                    placeholder: '',
                    onError: function (element) {
                        console.log('[lazyload] Error loading ' + element.data('src'));
                    },
                    afterLoad: function (element) {
                        if (element.is('img')) {
                            element.css('background-image', 'none');
                            element.css('min-height', '0');
                        } else if (element.is('div')) {
                            element.css('background-size', 'cover');
                            element.css('background-position', 'center');
                        }
                    }
                };
                $('img.lazy, div.lazy:not(.always-load)').Lazy({ visibleOnly: true, ...lazyLoadOptions });
                $('div.lazy.always-load').Lazy({ visibleOnly: false, ...lazyLoadOptions });
            }
        } catch (e) {}

        try {
            if ($.fn && typeof $.fn.tooltip === 'function') {
                $('[data-toggle="tooltip"]').tooltip();
            }
        } catch (e) {}

        try {
            if ($.fn && typeof $.fn.masonry === 'function') {
                var $grid = $('.grid').masonry({
                    percentPosition: true,
                    itemSelector: '.grid-item',
                    columnWidth: '.grid-sizer'
                });
                if ($grid.length && $.fn && typeof $.fn.imagesLoaded === 'function') {
                    $grid.imagesLoaded().progress(function () {
                        $grid.masonry('layout');
                    });
                }
                $('.lazy').on('load', function () {
                    $grid.masonry('layout');
                });
            }
        } catch (e) {}
    }

    function initBibCopy() {
        document.addEventListener('click', function (e) {
            var btn = e.target.closest ? e.target.closest('.bib-copy-btn') : null;
            if (!btn) return;
            var targetId = btn.getAttribute('data-bib-target');
            var codeEl = targetId ? document.getElementById(targetId) : null;
            if (!codeEl) return;
            var text = codeEl.innerText || codeEl.textContent || '';

            function fallbackCopy(val) {
                var ta = document.createElement('textarea');
                ta.value = val;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (err) {}
                document.body.removeChild(ta);
            }

            function markCopied() {
                if (!btn.dataset.origHtml) {
                    btn.dataset.origHtml = btn.innerHTML;
                }
                btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
                setTimeout(function () {
                    btn.innerHTML = btn.dataset.origHtml;
                }, 1500);
            }

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(markCopied).catch(function () {
                    fallbackCopy(text);
                    markCopied();
                });
            } else {
                fallbackCopy(text);
                markCopied();
            }
        });
    }

    function initProjectFilters() {
        var filterLinks = Array.prototype.slice.call(
            document.querySelectorAll('.project-category-nav [data-category-filter]')
        );
        if (!filterLinks.length) return;

        var sections = Array.prototype.slice.call(
            document.querySelectorAll('.project-category-section')
        );

        function applyCategoryFilter(filter, updateHash, shouldScroll) {
            filterLinks.forEach(function (el) {
                if (el.getAttribute('data-category-filter') === filter) {
                    el.classList.add('active');
                } else {
                    el.classList.remove('active');
                }
            });

            sections.forEach(function (sec) {
                if (filter === 'all' || sec.getAttribute('data-category') === filter) {
                    sec.style.display = '';
                } else {
                    sec.style.display = 'none';
                }
            });

            if (updateHash && window.history && window.history.replaceState) {
                var nextHash = filter === 'all' ? '#all' : '#cat-' + filter;
                window.history.replaceState(null, '', nextHash);
            }
            if (shouldScroll && window.scrollY > 80) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        }

        filterLinks.forEach(function (el) {
            el.addEventListener('click', function (e) {
                e.preventDefault();
                var filter = el.getAttribute('data-category-filter');
                if (filter) {
                    applyCategoryFilter(filter, true, true);
                }
            });
        });

        var initHash = window.location.hash || '';
        if (initHash.indexOf('#cat-') === 0) {
            var initCat = initHash.slice(5);
            var hasTarget = filterLinks.some(function (el) {
                return el.getAttribute('data-category-filter') === initCat;
            });
            if (hasTarget) {
                applyCategoryFilter(initCat, false, false);
            }
        }
    }

    function initGithubStars() {
        var btns = Array.prototype.slice.call(
            document.querySelectorAll('.project-star-btn[data-github-repo]')
        );
        btns.forEach(function (btn) {
            var repo = btn.getAttribute('data-github-repo');
            var countEl = btn.querySelector('.project-star-count');
            if (!repo || !countEl) return;

            var cacheKey = 'gh_stars_' + repo;
            function renderCount(val) {
                var text = String(val == null ? '' : val).trim();
                if (!text || /invalid|not found|error/i.test(text)) return;
                countEl.textContent = text;
                countEl.classList.remove('d-none');
            }

            try {
                var cached = window.sessionStorage && window.sessionStorage.getItem(cacheKey);
                if (cached !== null && cached !== '') {
                    renderCount(cached);
                    return;
                }
            } catch (e) {}

            function saveCache(text) {
                try {
                    if (window.sessionStorage) {
                        window.sessionStorage.setItem(cacheKey, String(text));
                    }
                } catch (e) {}
            }

            if (window.fetch) {
                window.fetch('https://img.shields.io/github/stars/' + repo + '.json')
                    .then(function (resp) { return resp.ok ? resp.json() : null; })
                    .then(function (data) {
                        if (data && data.value && !/invalid|not found|error/i.test(String(data.value))) {
                            renderCount(data.value);
                            saveCache(data.value);
                            return;
                        }
                        return window.fetch('https://api.github.com/repos/' + repo)
                            .then(function (resp2) { return resp2.ok ? resp2.json() : null; })
                            .then(function (data2) {
                                if (data2 && typeof data2.stargazers_count === 'number') {
                                    renderCount(data2.stargazers_count);
                                    saveCache(data2.stargazers_count);
                                }
                            });
                    })
                    .catch(function () {});
            }
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        initBibCopy();
        initProjectFilters();
        initGithubStars();
        initJqueryPlugins();
    });
})();

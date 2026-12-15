import { defineConfig } from 'vite';
export default defineConfig({
    base: './',
    // use `mpa` to return 404 on non-existing page, url, resources
    appType: 'mpa',  // ( spa, mpa ) set to 'mpa' allow dev server behave more like the Github Page; no relation to actual production app type (spa/mpa logic)
    build: {
        rolldownOptions: {
            // https://rolldown.rs/reference/InputOptions
            input: {
                main: 'index.html',
                saved: 'saved.html',
            },
            output: {
                minify: {
                    compress: {
                        dropConsole: true,
                        dropDebugger: true,
                    },
                },
            },
        },
    },
    plugins: [],  // at least an empty slot for cloudflare-pages to detect
});

# HEME website

The build context is this directory. Node generates HTML from the home page and seven guides in `docs/`. Nginx serves the output as an unprivileged user on port 8080. The static site has no external runtime dependencies or secrets.

## Preview from the repository root

```sh
docker build -t heme-site:alpha website
docker run --rm -d -p 127.0.0.1:18736:8080 heme-site:alpha
node website/test.mjs
```

Visit http://127.0.0.1:18736/. Check the demo using a WebGPU and JSPI capable browser. For static output without Docker run `node website/generate.mjs` and serve `website/dist/` from the root of a host.

## Refresh the game

```sh
./heme build "examples/13. Ion Wake"
node "examples/13. Ion Wake/test.mjs"
cp "examples/13. Ion Wake/build/project.heme/build/web/index.html" website/public/demo/index.html
```

The single file includes the player, shaders and assets. Keep the gameplay clip, poster and editor screenshot in `public/` in sync with the featured release. Review the exported game before publishing. It includes its playable content.

## Fly.io

The proposed app name is `heme-jameslandrum` in the personal organization. The configuration uses one small auto-stopping machine. Create the app only once and deploy from this directory.

```sh
cd website
fly apps create heme-jameslandrum --org personal
fly deploy --ha=false
fly certs add heme.jameslandrum.com
fly certs show heme.jameslandrum.com
```

In Cloudflare, use the DNS records reported by Fly for the heme subdomain. Leave the other sites unchanged. Verify certificate issuance and then run `node test.mjs https://heme.jameslandrum.com/`. Subsequent updates need only `fly deploy --ha=false`. A Git push alone does not deploy this service.

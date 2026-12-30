.PHONY: all desktop web run serve smoke smoke-window
all: desktop web

desktop:
	../../scripts/build-desktop.sh

web:
	../../scripts/build-web.sh

run: desktop
	./build/desktop/display-sprite

serve: web
	python3 -m http.server 8080 --bind 127.0.0.1 --directory build/web

smoke: desktop web
	./build/desktop/display-sprite --smoke
	node tests/web-smoke.mjs

smoke-window: desktop
	./build/desktop/display-sprite --smoke-window

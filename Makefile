EXAMPLE := examples/01. Display Sprite

.PHONY: all desktop web run serve test check lint smoke smoke-window verify compare prepare
all: desktop web

desktop web run serve smoke smoke-window:
	$(MAKE) -C "$(EXAMPLE)" $@

prepare:
	python3 scripts/generate-host.py

test: prepare
	./scripts/blood.sh test

check: prepare
	./scripts/blood.sh check

lint: prepare
	./scripts/blood.sh lint

verify: check lint test smoke

compare:
	$(MAKE) -C "examples/01. Display Sprite" web
	$(MAKE) -C "examples/02. Display Sprite Procedural" web
	node scripts/compare-demos.mjs

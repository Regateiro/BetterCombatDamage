INSTALL_PATH ?= ~/.local/share/FoundryVTT/Data/modules/bettercombatdamage
MODULE_DIR := bettercombatdamage
MODULE_FILES := $(MODULE_DIR)/module.json $(MODULE_DIR)/scripts
MODULE_VERSION := $(shell python3 -c "import json; print(json.load(open('$(MODULE_DIR)/module.json'))['version'])")
RELEASE_TAG := v$(MODULE_VERSION)

.PHONY: lint format format-check test check compress install clean release

lint:
	npm run lint

format:
	npm run format

format-check:
	npm run format:check

test:
	npm run test

check: lint format-check test

compress:
	rm -f module.zip
	cd $(MODULE_DIR)/ && zip -r ../module.zip module.json scripts -x '*.DS_Store'

install: compress
	rm -rf $(INSTALL_PATH)
	mkdir -p $(INSTALL_PATH)
	unzip -q module.zip -d $(INSTALL_PATH)

clean:
	rm -f module.zip

release:
	@echo "Releasing Better Combat Damage $(MODULE_VERSION) as $(RELEASE_TAG)"
	@test -z "$$(git status --porcelain)" || { echo "Working tree is dirty; commit before releasing."; exit 1; }
	@if git rev-parse -q --verify "refs/tags/$(RELEASE_TAG)" >/dev/null; then echo "Tag $(RELEASE_TAG) already exists."; exit 1; fi
	@git tag -a "$(RELEASE_TAG)" -m "Better Combat Damage $(MODULE_VERSION)"
	@git push origin "$(RELEASE_TAG)"
	@echo "Pushed $(RELEASE_TAG); CI will create the release with module.zip and module.json."

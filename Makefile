SHELL := /bin/bash
.PHONY: build release check open clean

build:
	./Scripts/build_web_extension.sh
	xcodebuild -project "FDM Safari.xcodeproj" \
		-scheme "FDM Safari" \
		-configuration Debug \
		-derivedDataPath Build \
		build

release:
	./Scripts/package_release.sh

check:
	./Scripts/build_web_extension.sh
	node --check "FDM Safari Extension/Resources/dist/js/service_worker_safari.js"

open:
	open "FDM Safari.xcodeproj"

clean:
	rm -rf Build

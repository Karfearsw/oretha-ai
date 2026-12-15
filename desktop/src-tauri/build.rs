fn main() {
    // Declare the one app-defined command so the capability ACL can
    // grant it to the local paste-code window only. The main window
    // loads a remote origin and gets NO IPC access.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["submit_code"]),
        ),
    )
    .expect("failed to run tauri-build");
}

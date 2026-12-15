fn main() {
    // Declare app-defined commands so the capability ACL can grant
    // them to local windows only: submit_code to the paste-code
    // window, pilot_* to the Pilot pill. The main window loads a
    // remote origin and gets NO IPC access — in particular it can
    // never reach Pilot input injection.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "submit_code",
                "pilot_status",
                "pilot_pair",
                "pilot_start",
                "pilot_pause",
                "pilot_resume",
                "pilot_stop",
                "pilot_decide",
                "pilot_interrupt",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}

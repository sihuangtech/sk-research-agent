use std::collections::HashMap;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem as Native, Submenu},
    AppHandle,
};

pub fn install(app: &AppHandle, t: &HashMap<String, String>) -> tauri::Result<()> {
    let action = |id: &str, key: &str, shortcut: Option<&str>| {
        MenuItem::with_id(app, id, &t[key], true, shortcut)
    };
    let about = action("desktop-about", "deskAbout", None)?;
    let update = action("desktop-update", "deskCheck", None)?;
    let settings = action("desktop-settings", "deskSettings", Some("Cmd+,"))?;
    let app_menu = Submenu::with_items(
        app,
        &t["windowTitle"],
        true,
        &[
            &about,
            &update,
            &settings,
            &Native::separator(app)?,
            &Native::hide(app, Some(&t["deskHide"]))?,
            &Native::quit(app, Some(&t["trayQuit"]))?,
        ],
    )?;
    let file = Submenu::with_items(
        app,
        &t["deskFile"],
        true,
        &[
            &action("desktop-new", "deskNew", Some("Cmd+N"))?,
            &action("desktop-open", "deskOpen", Some("Cmd+O"))?,
            &Native::close_window(app, Some(&t["deskClose"]))?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        &t["deskEdit"],
        true,
        &[
            &Native::undo(app, Some(&t["deskUndo"]))?,
            &Native::redo(app, Some(&t["deskRedo"]))?,
            &Native::separator(app)?,
            &Native::cut(app, Some(&t["deskCut"]))?,
            &Native::copy(app, Some(&t["deskCopy"]))?,
            &Native::paste(app, Some(&t["deskPaste"]))?,
            &Native::select_all(app, Some(&t["deskSelect"]))?,
        ],
    )?;
    let window = Submenu::with_items(
        app,
        &t["deskWindow"],
        true,
        &[
            &Native::minimize(app, Some(&t["deskMin"]))?,
            &Native::maximize(app, Some(&t["deskMax"]))?,
        ],
    )?;
    app.set_menu(Menu::with_items(app, &[&app_menu, &file, &edit, &window])?)?;
    Ok(())
}

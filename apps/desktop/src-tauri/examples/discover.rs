//! Prints what browser discovery finds on this Mac, for manual verification:
//!
//!     cargo run --example discover
//!
//! Output includes local profile names and paths; it is printed to the
//! terminal only and never written anywhere.

use browser_pick_lib::{browsers, platform};

fn main() {
    let Some(app_support_dir) = platform::application_support_dir() else {
        eprintln!("Application Support directory not found");
        std::process::exit(1);
    };
    let ctx = browsers::DiscoveryContext { app_support_dir };
    let found = browsers::discover(
        &browsers::supported_adapters(),
        &platform::SystemAppLocator,
        &ctx,
    );
    println!(
        "{}",
        serde_json::to_string_pretty(&found).expect("serializable")
    );
}

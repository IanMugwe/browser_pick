//! Manual check of the real launcher: `cargo run --example launch -- <app> [args…]`.
//! With one argument after the app it is treated as a URL to open in the app
//! (`LaunchPlan::OpenUrl`); with more, as arguments for a new instance
//! (`LaunchPlan::WithArguments`). Prints only the result.

fn main() {
    let mut args = std::env::args().skip(1);
    let app_path = args.next().expect("usage: launch <app> [args…]").into();
    let rest: Vec<String> = args.collect();
    let plan = if rest.len() == 1 {
        browser_pick_lib::launch::LaunchPlan::OpenUrl {
            app_path,
            url: rest[0].clone(),
        }
    } else {
        browser_pick_lib::launch::LaunchPlan::WithArguments {
            app_path,
            args: rest,
        }
    };
    #[cfg(target_os = "macos")]
    println!("{:?}", browser_pick_lib::platform::launch(&plan));
}

//! Safari.
//!
//! Safari (17+) has profiles, but macOS offers no supported way for another
//! application to open a URL in a specific Safari profile, and Safari's
//! profile data lives in its sandbox container, which other applications
//! cannot read without Full Disk Access. Browser Pick therefore reports
//! Safari with `ProfileSupport::Unsupported` and lists no profiles; links
//! open in whichever profile Safari chooses (specification §5.3: "Safari requires a
//! separate adapter", §16: "Do not silently bypass operating-system
//! restrictions").

use super::{
    BrowserAdapter, BrowserEngine, BrowserProfile, DiscoveryContext, ProfileDiscoveryError,
    ProfileSupport,
};

#[derive(Debug, Clone, Copy)]
pub struct SafariAdapter;

impl BrowserAdapter for SafariAdapter {
    fn id(&self) -> &'static str {
        "safari"
    }

    fn name(&self) -> &'static str {
        "Safari"
    }

    fn engine(&self) -> BrowserEngine {
        BrowserEngine::Safari
    }

    fn bundle_id(&self) -> &'static str {
        "com.apple.Safari"
    }

    fn profile_support(&self) -> ProfileSupport {
        ProfileSupport::Unsupported
    }

    fn discover_profiles(
        &self,
        _ctx: &DiscoveryContext,
    ) -> Result<Vec<BrowserProfile>, ProfileDiscoveryError> {
        Ok(Vec::new())
    }
}

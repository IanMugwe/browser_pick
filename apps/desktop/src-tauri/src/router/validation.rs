//! Validation of incoming links (README §5.8, §11.5, §11.6, §11.12).

use url::Url;

/// Longest link accepted. Real links, including long sign-in links, are far
/// shorter; this bounds memory for malformed or hostile input.
pub const MAX_URL_LENGTH: usize = 32 * 1024;

/// Why a link was not accepted. Messages are shown to the user, so they
/// never contain the link itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Rejection {
    /// Not an http or https link. Holds the scheme only (e.g. `ftp`).
    UnsupportedScheme(String),
    MissingHost,
    TooLong,
}

impl Rejection {
    /// Stable code for the frontend.
    pub fn code(&self) -> &'static str {
        match self {
            Rejection::UnsupportedScheme(_) => "unsupportedScheme",
            Rejection::MissingHost => "missingHost",
            Rejection::TooLong => "tooLong",
        }
    }

    /// Message safe to show to the user.
    pub fn message(&self) -> String {
        match self {
            Rejection::UnsupportedScheme(scheme) => format!(
                "Links starting with \"{scheme}:\" aren't supported. Browser Pick only opens web links (http and https)."
            ),
            Rejection::MissingHost => "The link has no website address.".to_owned(),
            Rejection::TooLong => "The link is too long to be a valid web address.".to_owned(),
        }
    }
}

/// Accepts http and https links with a host, up to [`MAX_URL_LENGTH`].
pub fn validate(url: &Url) -> Result<(), Rejection> {
    if url.as_str().len() > MAX_URL_LENGTH {
        return Err(Rejection::TooLong);
    }
    match url.scheme() {
        "http" | "https" => {}
        // The URL parser guarantees schemes are short ASCII; still cap what is shown.
        other => {
            return Err(Rejection::UnsupportedScheme(
                other.chars().take(32).collect(),
            ));
        }
    }
    if url.host_str().is_none_or(str::is_empty) {
        return Err(Rejection::MissingHost);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(raw: &str) -> Result<(), Rejection> {
        validate(&Url::parse(raw).expect("parsable test URL"))
    }

    #[test]
    fn accepts_http_and_https() {
        assert_eq!(check("https://example.com/"), Ok(()));
        assert_eq!(check("http://example.com/"), Ok(()));
        assert_eq!(check("http://localhost:8123/callback?code=abc"), Ok(()));
        assert_eq!(check("https://[::1]:9000/"), Ok(()));
    }

    #[test]
    fn rejects_other_schemes_naming_only_the_scheme() {
        for (raw, scheme) in [
            ("ftp://example.com/file", "ftp"),
            ("file:///etc/passwd", "file"),
            ("javascript:alert(1)", "javascript"),
            ("mailto:someone@example.com", "mailto"),
            ("vscode://some.extension/auth?code=SECRET", "vscode"),
        ] {
            let rejection = check(raw).unwrap_err();
            assert_eq!(rejection, Rejection::UnsupportedScheme(scheme.into()));
            assert_eq!(rejection.code(), "unsupportedScheme");
            assert!(!rejection.message().contains("SECRET"));
            assert!(rejection.message().contains(&format!("\"{scheme}:\"")));
        }
    }

    #[test]
    fn rejects_overlong_links() {
        let raw = format!("https://example.com/?q={}", "a".repeat(MAX_URL_LENGTH));
        assert_eq!(check(&raw), Err(Rejection::TooLong));
    }

    #[test]
    fn accepts_links_at_the_length_limit() {
        let prefix = "https://example.com/?q=";
        let raw = format!("{prefix}{}", "a".repeat(MAX_URL_LENGTH - prefix.len()));
        assert_eq!(raw.len(), MAX_URL_LENGTH);
        assert_eq!(check(&raw), Ok(()));
    }

    #[test]
    fn messages_never_contain_the_link() {
        for r in [
            Rejection::UnsupportedScheme("ftp".into()),
            Rejection::MissingHost,
            Rejection::TooLong,
        ] {
            assert!(!r.message().contains("://"));
        }
    }
}

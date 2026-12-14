//! Validation of incoming links (specification §5.8, §11.5, §11.6, §11.12).

use url::{Host, Url};

use crate::preferences::SecurityPreferences;

/// Longest link accepted. Real links, including long sign-in links, are far
/// shorter; this bounds memory for malformed or hostile input.
pub const MAX_URL_LENGTH: usize = 32 * 1024;

/// Why a link was not accepted. Messages are shown to the user, so they
/// never contain the link itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Rejection {
    /// Not an http or https link. Holds the scheme only (e.g. `ftp`).
    UnsupportedScheme(String),
    /// `http` or `https` turned off in preferences (`allowHttp`/`allowHttps`).
    SchemeDisabled(String),
    MissingHost,
    TooLong,
}

impl Rejection {
    /// Stable code for the frontend.
    pub fn code(&self) -> &'static str {
        match self {
            Rejection::UnsupportedScheme(_) => "unsupportedScheme",
            Rejection::SchemeDisabled(_) => "schemeDisabled",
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
            Rejection::SchemeDisabled(scheme) => format!(
                "Browser Pick is set not to open \"{scheme}:\" links (see allowHttp and allowHttps in its preferences)."
            ),
            Rejection::MissingHost => "The link has no website address.".to_owned(),
            Rejection::TooLong => "The link is too long to be a valid web address.".to_owned(),
        }
    }
}

/// Accepts http and https links with a host, up to [`MAX_URL_LENGTH`],
/// unless the scheme is turned off in `policy`.
pub fn validate(url: &Url, policy: &SecurityPreferences) -> Result<(), Rejection> {
    if url.as_str().len() > MAX_URL_LENGTH {
        return Err(Rejection::TooLong);
    }
    match url.scheme() {
        "http" if !policy.allow_http => return Err(Rejection::SchemeDisabled("http".into())),
        "https" if !policy.allow_https => return Err(Rejection::SchemeDisabled("https".into())),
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

/// True for addresses on this Mac: `localhost` (and `*.localhost`),
/// `127.0.0.0/8` and `::1`. Such links are usually sign-in callbacks or
/// local development servers (specification §10).
pub fn is_local(url: &Url) -> bool {
    match url.host() {
        Some(Host::Domain(d)) => {
            let d = d.trim_end_matches('.').to_ascii_lowercase();
            d == "localhost" || d.ends_with(".localhost")
        }
        Some(Host::Ipv4(ip)) => ip.is_loopback(),
        Some(Host::Ipv6(ip)) => ip.is_loopback(),
        None => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(raw: &str) -> Result<(), Rejection> {
        validate(
            &Url::parse(raw).expect("parsable test URL"),
            &SecurityPreferences::default(),
        )
    }

    #[test]
    fn honours_allow_http_and_allow_https() {
        let url = |raw| Url::parse(raw).unwrap();
        let no_http = SecurityPreferences {
            allow_http: false,
            ..Default::default()
        };
        assert_eq!(
            validate(&url("http://example.com/"), &no_http),
            Err(Rejection::SchemeDisabled("http".into()))
        );
        assert_eq!(validate(&url("https://example.com/"), &no_http), Ok(()));
        let no_https = SecurityPreferences {
            allow_https: false,
            ..Default::default()
        };
        let rejection = validate(&url("https://example.com/"), &no_https).unwrap_err();
        assert_eq!(rejection.code(), "schemeDisabled");
        assert!(rejection.message().contains("\"https:\""));
    }

    #[test]
    fn recognises_local_addresses() {
        for local in [
            "http://localhost:8080/callback",
            "http://LOCALHOST/",
            "http://app.localhost/",
            "http://127.0.0.1:5173/",
            "http://127.8.9.10/",
            "http://[::1]:3000/",
        ] {
            assert!(is_local(&Url::parse(local).unwrap()), "{local}");
        }
        for remote in [
            "https://example.com/",
            "https://localhost.example.com/",
            "http://10.0.0.1/",
            "http://192.168.1.1/",
            "http://[::2]/",
        ] {
            assert!(!is_local(&Url::parse(remote).unwrap()), "{remote}");
        }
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
            Rejection::SchemeDisabled("http".into()),
            Rejection::MissingHost,
            Rejection::TooLong,
        ] {
            assert!(!r.message().contains("://"));
        }
    }
}

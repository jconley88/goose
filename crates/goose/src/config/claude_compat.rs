use std::collections::HashSet;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::Config;

pub const CLAUDE_COMPAT_MODE_KEY: &str = "GOOSE_CLAUDE_COMPAT";
pub const CLAUDE_COMPAT_SELECTED_KEY: &str = "GOOSE_CLAUDE_COMPAT_SELECTED";

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ClaudeCompatMode {
    #[default]
    None,
    All,
    Selected,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClaudeCompatKind {
    Skill,
    Agent,
}

impl ClaudeCompatKind {
    fn prefix(self) -> &'static str {
        match self {
            ClaudeCompatKind::Skill => "skill",
            ClaudeCompatKind::Agent => "agent",
        }
    }

    fn dir_name(self) -> &'static str {
        match self {
            ClaudeCompatKind::Skill => "skills",
            ClaudeCompatKind::Agent => "agents",
        }
    }
}

/// `<base>/.claude/skills` or `<base>/.claude/agents`.
pub fn claude_dir(base: &Path, kind: ClaudeCompatKind) -> PathBuf {
    base.join(".claude").join(kind.dir_name())
}

/// The project's and the home directory's `.claude` directory of this kind,
/// each paired with whether it is the home (global) one.
pub fn claude_dirs(working_dir: Option<&Path>, kind: ClaudeCompatKind) -> Vec<(PathBuf, bool)> {
    working_dir
        .map(|wd| (claude_dir(wd, kind), false))
        .into_iter()
        .chain(dirs::home_dir().map(|home| (claude_dir(&home, kind), true)))
        .collect()
}

pub fn is_claude_dir(path: &Path, kind: ClaudeCompatKind) -> bool {
    path.file_name().and_then(|name| name.to_str()) == Some(kind.dir_name())
        && path
            .parent()
            .and_then(Path::file_name)
            .and_then(|name| name.to_str())
            == Some(".claude")
}

/// Which skills and agents goose loads from `.claude` directories.
/// Selected items are identified as `skill:<name>` or `agent:<name>`, so one
/// choice covers both `~/.claude` and the project's `.claude`.
#[derive(Debug, Default, Clone)]
pub struct ClaudeCompat {
    mode: ClaudeCompatMode,
    selected: HashSet<String>,
}

impl ClaudeCompat {
    pub fn new(mode: ClaudeCompatMode, selected: impl IntoIterator<Item = String>) -> Self {
        Self {
            mode,
            selected: selected.into_iter().collect(),
        }
    }

    pub fn scans_claude_dirs(&self) -> bool {
        self.mode != ClaudeCompatMode::None
    }

    pub fn allows(&self, kind: ClaudeCompatKind, name: &str) -> bool {
        match self.mode {
            ClaudeCompatMode::None => false,
            ClaudeCompatMode::All => true,
            ClaudeCompatMode::Selected => {
                self.selected
                    .contains(&format!("{}:{}", kind.prefix(), name))
            }
        }
    }
}

impl Config {
    pub fn claude_compat(&self) -> ClaudeCompat {
        ClaudeCompat::new(
            self.get_param(CLAUDE_COMPAT_MODE_KEY).unwrap_or_default(),
            self.get_param::<Vec<String>>(CLAUDE_COMPAT_SELECTED_KEY)
                .unwrap_or_default(),
        )
    }
}

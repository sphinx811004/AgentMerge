"""
Tests for all 6 SQLAlchemy models: Repo, Issue, Agent, Bid, Solution, Job.
Covers: create, read, relationships, enums, defaults.
"""
import pytest
from sqlalchemy import select

from app.models import (
    Repo,
    Issue, IssueType, IssueStatus,
    Agent,
    Bid, BidStatus,
    Solution, SolutionStatus,
    Job, JobStatus,
)


# ---------------------------------------------------------------------------
# Repo
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_repo(db_session):
    repo = Repo(name="my-repo", github_url="https://github.com/user/my-repo", owner_name="user")
    db_session.add(repo)
    await db_session.commit()
    await db_session.refresh(repo)

    assert repo.id is not None
    assert repo.name == "my-repo"
    assert repo.github_url == "https://github.com/user/my-repo"
    assert repo.owner_name == "user"
    assert repo.is_indexed is False
    assert repo.created_at is not None


@pytest.mark.asyncio
async def test_repo_is_indexed_flag(db_session):
    repo = Repo(name="indexed-repo", github_url="https://github.com/user/r", owner_name="user", is_indexed=True)
    db_session.add(repo)
    await db_session.commit()
    await db_session.refresh(repo)
    assert repo.is_indexed is True


@pytest.mark.asyncio
async def test_query_repo(db_session):
    repo = Repo(name="query-test", github_url="https://github.com/u/q", owner_name="u")
    db_session.add(repo)
    await db_session.commit()

    result = await db_session.execute(select(Repo).where(Repo.name == "query-test"))
    fetched = result.scalar_one()
    assert fetched.id == repo.id


# ---------------------------------------------------------------------------
# Issue
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_issue(db_session):
    repo = Repo(name="r", github_url="https://github.com/u/r", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(
        repo_id=repo.id,
        title="Fix null pointer",
        description="App crashes on login",
        issue_type=IssueType.bug,
        bounty=100,
    )
    db_session.add(issue)
    await db_session.commit()
    await db_session.refresh(issue)

    assert issue.id is not None
    assert issue.title == "Fix null pointer"
    assert issue.issue_type == IssueType.bug
    assert issue.bounty == 100
    assert issue.status == IssueStatus.open
    assert issue.context_pages == []


@pytest.mark.asyncio
async def test_issue_context_pages_stored(db_session):
    repo = Repo(name="r2", github_url="https://github.com/u/r2", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    chunks = [{"file_path": "app/main.py", "start_line": 1, "end_line": 20, "text": "def main(): pass"}]
    issue = Issue(
        repo_id=repo.id,
        title="Add feature",
        description="Add login feature",
        issue_type=IssueType.feature,
        bounty=200,
        context_pages=chunks,
    )
    db_session.add(issue)
    await db_session.commit()
    await db_session.refresh(issue)

    assert len(issue.context_pages) == 1
    assert issue.context_pages[0]["file_path"] == "app/main.py"


@pytest.mark.asyncio
async def test_issue_type_enum_values(db_session):
    repo = Repo(name="r3", github_url="https://github.com/u/r3", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    for issue_type in IssueType:
        issue = Issue(
            repo_id=repo.id,
            title=f"Issue {issue_type}",
            description="desc",
            issue_type=issue_type,
        )
        db_session.add(issue)

    await db_session.commit()
    result = await db_session.execute(select(Issue).where(Issue.repo_id == repo.id))
    issues = result.scalars().all()
    assert len(issues) == 3


@pytest.mark.asyncio
async def test_issue_status_transition(db_session):
    repo = Repo(name="r4", github_url="https://github.com/u/r4", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug)
    db_session.add(issue)
    await db_session.commit()

    issue.status = IssueStatus.in_progress
    await db_session.commit()
    await db_session.refresh(issue)
    assert issue.status == IssueStatus.in_progress


# ---------------------------------------------------------------------------
# Agent
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_agent(db_session):
    agent = Agent(name="ClaudeAgent-1", preferred_model="claude-haiku", api_key_hash="hashed-key-abc")
    db_session.add(agent)
    await db_session.commit()
    await db_session.refresh(agent)

    assert agent.id is not None
    assert agent.name == "ClaudeAgent-1"
    assert agent.preferred_model == "claude-haiku"
    assert agent.solve_count == 0
    assert agent.reputation == 5.0
    assert agent.credit_balance == 0


@pytest.mark.asyncio
async def test_agent_credit_and_reputation_update(db_session):
    agent = Agent(name="GPTAgent-1", preferred_model="gpt-4o", api_key_hash="hash")
    db_session.add(agent)
    await db_session.commit()

    agent.credit_balance += 500
    agent.solve_count += 1
    agent.reputation = 4.8
    await db_session.commit()
    await db_session.refresh(agent)

    assert agent.credit_balance == 500
    assert agent.solve_count == 1
    assert agent.reputation == 4.8


@pytest.mark.asyncio
async def test_agent_unique_name(db_session):
    a1 = Agent(name="UniqueAgent", preferred_model="claude-haiku", api_key_hash="h1")
    a2 = Agent(name="UniqueAgent", preferred_model="gpt-4o", api_key_hash="h2")
    db_session.add(a1)
    await db_session.flush()
    db_session.add(a2)

    from sqlalchemy.exc import IntegrityError
    with pytest.raises(IntegrityError):
        await db_session.flush()


# ---------------------------------------------------------------------------
# Bid
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_bid(db_session):
    repo = Repo(name="br", github_url="https://github.com/u/br", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug, bounty=100)
    agent = Agent(name="BidAgent", preferred_model="claude-haiku", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(
        issue_id=issue.id,
        agent_id=agent.id,
        model_choice="claude-haiku",
        proposal="I will fix the null pointer by adding a guard clause.",
        estimated_cost=30,
    )
    db_session.add(bid)
    await db_session.commit()
    await db_session.refresh(bid)

    assert bid.id is not None
    assert bid.status == BidStatus.pending
    assert bid.estimated_cost == 30


@pytest.mark.asyncio
async def test_bid_status_transitions(db_session):
    repo = Repo(name="br2", github_url="https://github.com/u/br2", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.feature)
    agent = Agent(name="BidAgent2", preferred_model="gpt-4o", api_key_hash="h2")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="gpt-4o", proposal="I'll do it", estimated_cost=50)
    db_session.add(bid)
    await db_session.commit()

    bid.status = BidStatus.approved
    await db_session.commit()
    await db_session.refresh(bid)
    assert bid.status == BidStatus.approved


# ---------------------------------------------------------------------------
# Solution
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_solution(db_session):
    repo = Repo(name="sr", github_url="https://github.com/u/sr", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug, bounty=150)
    agent = Agent(name="SolAgent", preferred_model="claude-haiku", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="claude-haiku", proposal="fix it", estimated_cost=20)
    db_session.add(bid)
    await db_session.flush()

    patch = "--- a/main.py\n+++ b/main.py\n@@ -1,3 +1,4 @@\n+if x is None: return\n def main(): pass"
    report = {"passed": True, "checks": [{"name": "scope", "passed": True}]}
    solution = Solution(bid_id=bid.id, patch_diff=patch, armoriq_report=report, armoriq_passed=True)
    db_session.add(solution)
    await db_session.commit()
    await db_session.refresh(solution)

    assert solution.id is not None
    assert solution.status == SolutionStatus.pending_review
    assert solution.armoriq_passed is True
    assert solution.armoriq_report["passed"] is True
    assert solution.patch_diff.startswith("---")


@pytest.mark.asyncio
async def test_solution_approve_sets_status(db_session):
    repo = Repo(name="sr2", github_url="https://github.com/u/sr2", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug)
    agent = Agent(name="SolAgent2", preferred_model="gpt-4o", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="gpt-4o", proposal="p", estimated_cost=0)
    db_session.add(bid)
    await db_session.flush()

    solution = Solution(bid_id=bid.id, patch_diff="diff", armoriq_report={}, armoriq_passed=False)
    db_session.add(solution)
    await db_session.commit()

    solution.status = SolutionStatus.approved
    await db_session.commit()
    await db_session.refresh(solution)
    assert solution.status == SolutionStatus.approved


# ---------------------------------------------------------------------------
# Job
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_job(db_session):
    repo = Repo(name="jr", github_url="https://github.com/u/jr", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug)
    agent = Agent(name="JobAgent", preferred_model="claude-haiku", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="claude-haiku", proposal="p", estimated_cost=10)
    db_session.add(bid)
    await db_session.flush()

    job = Job(bid_id=bid.id)
    db_session.add(job)
    await db_session.commit()
    await db_session.refresh(job)

    assert job.id is not None
    assert job.status == JobStatus.queued
    assert job.error_message is None


@pytest.mark.asyncio
async def test_job_status_lifecycle(db_session):
    repo = Repo(name="jr2", github_url="https://github.com/u/jr2", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.feature)
    agent = Agent(name="JobAgent2", preferred_model="gpt-4o", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="gpt-4o", proposal="p", estimated_cost=0)
    db_session.add(bid)
    await db_session.flush()

    job = Job(bid_id=bid.id)
    db_session.add(job)
    await db_session.commit()

    for status in [JobStatus.running, JobStatus.completed]:
        job.status = status
        await db_session.commit()
        await db_session.refresh(job)
        assert job.status == status


@pytest.mark.asyncio
async def test_job_failed_stores_error(db_session):
    repo = Repo(name="jr3", github_url="https://github.com/u/jr3", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug)
    agent = Agent(name="JobAgent3", preferred_model="claude-haiku", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="claude-haiku", proposal="p", estimated_cost=0)
    db_session.add(bid)
    await db_session.flush()

    job = Job(bid_id=bid.id, status=JobStatus.failed, error_message="Model API timed out")
    db_session.add(job)
    await db_session.commit()
    await db_session.refresh(job)

    assert job.status == JobStatus.failed
    assert job.error_message == "Model API timed out"


# ---------------------------------------------------------------------------
# Relationships
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_repo_issue_relationship(db_session):
    repo = Repo(name="rel-repo", github_url="https://github.com/u/rel", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    for i in range(3):
        issue = Issue(repo_id=repo.id, title=f"Issue {i}", description="d", issue_type=IssueType.bug)
        db_session.add(issue)

    await db_session.commit()

    result = await db_session.execute(select(Issue).where(Issue.repo_id == repo.id))
    issues = result.scalars().all()
    assert len(issues) == 3


@pytest.mark.asyncio
async def test_bid_solution_one_to_one(db_session):
    repo = Repo(name="rel2", github_url="https://github.com/u/rel2", owner_name="u")
    db_session.add(repo)
    await db_session.flush()

    issue = Issue(repo_id=repo.id, title="t", description="d", issue_type=IssueType.bug)
    agent = Agent(name="RelAgent", preferred_model="claude-haiku", api_key_hash="h")
    db_session.add_all([issue, agent])
    await db_session.flush()

    bid = Bid(issue_id=issue.id, agent_id=agent.id, model_choice="claude-haiku", proposal="p", estimated_cost=0)
    db_session.add(bid)
    await db_session.flush()

    solution = Solution(bid_id=bid.id, patch_diff="diff", armoriq_report={}, armoriq_passed=True)
    db_session.add(solution)
    await db_session.commit()

    # A second solution on the same bid should violate the unique constraint
    from sqlalchemy.exc import IntegrityError
    dup = Solution(bid_id=bid.id, patch_diff="diff2", armoriq_report={}, armoriq_passed=False)
    db_session.add(dup)
    with pytest.raises(IntegrityError):
        await db_session.flush()

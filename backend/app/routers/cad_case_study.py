import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
import mariadb

from app.db import db_cursor
from app.schemas import (
    CadCaseFileKind,
    CadCaseFileOut,
    CadCaseStudyListItem,
    CadCaseStudyPlanIn,
    CadCaseStudyPlanOut,
)

router = APIRouter(prefix="/cad-case-studies", tags=["cad-case-studies"])

# CAD CAM Case Study plans and required image/video uploads.


UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads" / "cad-cases"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".avi", ".mkv"}
IMAGE_MAX_BYTES = 10 * 1024 * 1024
VIDEO_MAX_BYTES = 80 * 1024 * 1024
FILE_KINDS = [item.value for item in CadCaseFileKind]

PLAN_SELECT = """
    p.plan_id, p.scheduler_detail_id, p.work_id, w.work_name,
    p.number_of_phases, p.upper_stages, p.lower_stages,
    p.duration_months, p.amount, p.treatment_plan, p.status,
    p.created_at, p.updated_at,
    sd.scheduler_id, sd.work_no, sd.patient_name,
    cu.branch_name AS customer_name
"""


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _as_float(value) -> float:
    return float(value or 0)


def _as_int(value) -> int:
    return int(value or 0)


def _empty_files() -> dict[str, list[CadCaseFileOut]]:
    return {kind: [] for kind in FILE_KINDS}


def _row_to_file(row: dict) -> CadCaseFileOut:
    return CadCaseFileOut(
        file_id=row["file_id"],
        scheduler_detail_id=row["scheduler_detail_id"],
        file_kind=row["file_kind"],
        file_path=row["file_path"],
        original_name=row.get("original_name"),
        content_type=row.get("content_type"),
    )


def _load_files(cursor, detail_id: int) -> dict[str, list[CadCaseFileOut]]:
    grouped = _empty_files()
    cursor.execute(
        """
        SELECT file_id, scheduler_detail_id, file_kind, file_path, original_name, content_type
        FROM cad_case_study_files
        WHERE scheduler_detail_id = %s
        ORDER BY file_id
        """,
        (detail_id,),
    )
    for row in cursor.fetchall():
        grouped[row["file_kind"]].append(_row_to_file(row))
    return grouped


def _require_media(cursor, detail_id: int) -> dict[str, list[CadCaseFileOut]]:
    files = _load_files(cursor, detail_id)
    if not files["image"] or not files["video"]:
        raise HTTPException(
            status_code=400,
            detail="At least one image and one video are required",
        )
    return files


def _row_to_plan(row: dict, files: dict[str, list[CadCaseFileOut]] | None = None) -> CadCaseStudyPlanOut:
    return CadCaseStudyPlanOut(
        plan_id=row["plan_id"],
        scheduler_id=row["scheduler_id"],
        scheduler_detail_id=row["scheduler_detail_id"],
        work_no=row.get("work_no"),
        work_id=row["work_id"],
        work_name=row.get("work_name"),
        patient_name=row.get("patient_name"),
        customer_name=row.get("customer_name"),
        number_of_phases=_as_int(row.get("number_of_phases")),
        upper_stages=_as_int(row.get("upper_stages")),
        lower_stages=_as_int(row.get("lower_stages")),
        duration_months=_as_float(row.get("duration_months")),
        amount=_as_float(row.get("amount")),
        treatment_plan=row.get("treatment_plan"),
        status=row["status"],
        files=files or _empty_files(),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


def _load_approved_detail(cursor, scheduler_id: int, detail_id: int) -> dict:
    cursor.execute(
        """
        SELECT sch.scheduler_id AS scheduler_detail_id, sch.scheduler_id,
               sch.mdo_code AS work_no, sch.work_id,
               sch.patient_name, w.work_name, cu.branch_name AS customer_name,
               cs.approval_status
        FROM schedulers sch
        JOIN customers cu ON cu.customer_id = sch.customer_id
        JOIN works w ON w.work_id = sch.work_id
        JOIN scheduler_case_studies cs ON cs.scheduler_detail_id = sch.scheduler_id
        WHERE sch.scheduler_id = %s
        """,
        (scheduler_id,),
    )
    row = cursor.fetchone()
    if not row:
        raise HTTPException(
            status_code=404,
            detail="Approved case study data collection not found",
        )
    cursor.execute(
        """
        SELECT 1
        FROM scheduler_case_plans
        WHERE scheduler_detail_id = %s AND approval_status = 'Approved'
        LIMIT 1
        """,
        (scheduler_id,),
    )
    plan_approved = bool(cursor.fetchone())
    if row.get("approval_status") != "Approved" and not plan_approved:
        raise HTTPException(
            status_code=400,
            detail="Work must be approved in Case Study Data Collection first",
        )
    return row


def _fetch_plan(cursor, scheduler_id: int, detail_id: int) -> dict | None:
    cursor.execute(
        f"""
        SELECT {PLAN_SELECT}
        FROM cad_case_studies p
        JOIN schedulers sch ON sch.scheduler_id = p.scheduler_detail_id
        JOIN customers cu ON cu.customer_id = sch.customer_id
        JOIN works w ON w.work_id = p.work_id
        WHERE sch.scheduler_id = %s
          AND p.scheduler_detail_id = sch.scheduler_id
        """,
        (scheduler_id,),
    )
    return cursor.fetchone()


def _next_case_name(cursor, scheduler_detail_id: int) -> str:
    cursor.execute(
        """
        SELECT COALESCE(MAX(CAST(SUBSTRING(case_name, 6) AS UNSIGNED)), 0) AS max_no
        FROM cad_case_studies
        WHERE scheduler_detail_id = %s
          AND case_name REGEXP '^CASE#[0-9]+$'
        """,
        (scheduler_detail_id,),
    )
    row = cursor.fetchone()
    return f"CASE#{int(row['max_no'] or 0) + 1}"


def _row_to_list_item(row: dict) -> CadCaseStudyListItem:
    return CadCaseStudyListItem(
        scheduler_id=row["scheduler_id"],
        scheduler_detail_id=row["scheduler_detail_id"],
        work_no=row["work_no"],
        work_id=row["work_id"],
        clinic_name=row.get("clinic_name"),
        source_plan_id=row["source_plan_id"],
        plan_no=row["plan_no"],
        patient_name=row.get("patient_name"),
        type_of_case_study=row.get("type_of_case_study"),
        case_name=row.get("case_name"),
        cad_plan_id=row.get("cad_plan_id"),
        scheduler_status=row.get("scheduler_status") or "Active",
        verification_status=row.get("verification_status") or (
            "Pending Verification" if row.get("cad_plan_id") else None
        ),
    )


PLAN_LIST_SELECT = """
    sch.scheduler_id, sch.scheduler_id AS scheduler_detail_id, sch.mdo_code AS work_no, sch.work_id,
    cs.clinic_name,
    cp.plan_id AS source_plan_id, cp.plan_name AS plan_no,
    COALESCE(NULLIF(cs.patient_name, ''), sch.patient_name) AS patient_name,
    cp.type_of_case_study,
    NULL AS case_name, NULL AS cad_plan_id,
    COALESCE(sch.status, 'Active') AS scheduler_status
"""

CASE_LIST_SELECT = """
    sch.scheduler_id, sch.scheduler_id AS scheduler_detail_id, sch.mdo_code AS work_no, sch.work_id,
    cs.clinic_name,
    cp.plan_id AS source_plan_id, cp.plan_name AS plan_no,
    COALESCE(NULLIF(cs.patient_name, ''), sch.patient_name) AS patient_name,
    cp.type_of_case_study,
    cad.case_name, cad.plan_id AS cad_plan_id,
    COALESCE(f.initial_verification_status, 'Pending Verification') AS verification_status,
    COALESCE(sch.status, 'Active') AS scheduler_status
"""


def _approved_plans_sql() -> str:
    return f"""
        SELECT {PLAN_LIST_SELECT}
        FROM scheduler_case_plans cp
        JOIN schedulers sch ON sch.scheduler_id = cp.scheduler_detail_id
        LEFT JOIN scheduler_case_studies cs
          ON cs.scheduler_detail_id = sch.scheduler_id
        WHERE cp.approval_status = 'Approved'
    """


def _created_cases_sql() -> str:
    return f"""
        SELECT {CASE_LIST_SELECT}
        FROM cad_case_studies cad
        JOIN scheduler_case_plans cp ON cp.plan_id = cad.source_plan_id
        JOIN schedulers sch ON sch.scheduler_id = cp.scheduler_detail_id
        LEFT JOIN scheduler_case_studies cs
          ON cs.scheduler_detail_id = sch.scheduler_id
        LEFT JOIN cad_cam_findings f
          ON f.scheduler_detail_id = sch.scheduler_id
        WHERE cp.approval_status = 'Approved'
          AND cad.case_name IS NOT NULL
    """


def _load_approved_plan(cursor, scheduler_id: int, plan_id: int) -> dict:
    cursor.execute(
        """
        SELECT cp.plan_id, cp.scheduler_detail_id, cp.plan_name, cp.approval_status,
               sch.scheduler_id, sch.work_id, sch.mdo_code AS work_no
        FROM scheduler_case_plans cp
        JOIN schedulers sch ON sch.scheduler_id = cp.scheduler_detail_id
        WHERE cp.plan_id = %s AND sch.scheduler_id = %s
        """,
        (plan_id, scheduler_id),
    )
    row = cursor.fetchone()
    if not row or row.get("approval_status") != "Approved":
        raise HTTPException(
            status_code=404,
            detail="Approved plan not found",
        )
    return row


def _ensure_work(cursor, work_id: int) -> None:
    cursor.execute("SELECT work_id FROM works WHERE work_id = %s", (work_id,))
    if not cursor.fetchone():
        raise HTTPException(status_code=400, detail="Selected work does not exist")


def _delete_upload(file_path: str | None) -> None:
    if not file_path:
        return
    filename = Path(file_path).name
    destination = UPLOAD_DIR / filename
    if destination.exists():
        destination.unlink()


async def _store_upload(kind: CadCaseFileKind, upload: UploadFile) -> tuple[str, str | None, str | None]:
    if not upload.filename:
        raise HTTPException(status_code=400, detail="A file is required")
    extension = Path(upload.filename).suffix.lower()
    is_video = kind == CadCaseFileKind.video
    allowed = VIDEO_EXTENSIONS if is_video else IMAGE_EXTENSIONS
    if extension not in allowed:
        raise HTTPException(
            status_code=400,
            detail="Video must be mp4, webm, mov, avi, or mkv"
            if is_video
            else "Image must be png, jpg, jpeg, gif, or webp",
        )
    content = await upload.read()
    if not content:
        raise HTTPException(status_code=400, detail="File is empty")
    limit = VIDEO_MAX_BYTES if is_video else IMAGE_MAX_BYTES
    if len(content) > limit:
        raise HTTPException(
            status_code=400,
            detail="Video must be 80MB or smaller" if is_video else "Image must be 10MB or smaller",
        )
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{extension}"
    destination = UPLOAD_DIR / filename
    destination.write_bytes(content)
    return f"/uploads/cad-cases/{filename}", upload.filename, upload.content_type


def _search_clause(include_case_name: bool) -> tuple[str, int]:
    clause = """
        AND (
            sch.mdo_code LIKE %s
            OR cp.plan_name LIKE %s
            OR cs.clinic_name LIKE %s
            OR cs.patient_name LIKE %s
            OR sch.patient_name LIKE %s
            OR cp.type_of_case_study LIKE %s
    """
    count = 6
    if include_case_name:
        clause += " OR cad.case_name LIKE %s"
        count += 1
    return clause + ")", count


@router.get("/", response_model=list[CadCaseStudyListItem])
def list_cad_case_studies(search: str | None = Query(default=None)):
    try:
        with db_cursor() as cursor:
            sql = _approved_plans_sql()
            params: list = []
            if search and search.strip():
                clause, count = _search_clause(False)
                sql += clause
                params.extend([f"%{search.strip()}%"] * count)
            sql += " ORDER BY cp.plan_id"
            cursor.execute(sql, tuple(params))
            return [_row_to_list_item(row) for row in cursor.fetchall()]
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.get("/cases", response_model=list[CadCaseStudyListItem])
def list_created_cad_cases(search: str | None = Query(default=None)):
    try:
        with db_cursor() as cursor:
            sql = _created_cases_sql()
            params: list = []
            if search and search.strip():
                clause, count = _search_clause(True)
                sql += clause
                params.extend([f"%{search.strip()}%"] * count)
            sql += " ORDER BY cad.plan_id"
            cursor.execute(sql, tuple(params))
            return [_row_to_list_item(row) for row in cursor.fetchall()]
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.get("/finalised", response_model=list[CadCaseStudyListItem])
def list_finalised_cad_cases(search: str | None = Query(default=None)):
    try:
        with db_cursor() as cursor:
            sql = _created_cases_sql() + " AND f.work_approval_status = 'Approved'"
            params: list = []
            if search and search.strip():
                clause, count = _search_clause(True)
                sql += clause
                params.extend([f"%{search.strip()}%"] * count)
            sql += " ORDER BY f.work_approved_at DESC, cad.plan_id DESC"
            cursor.execute(sql, tuple(params))
            return [_row_to_list_item(row) for row in cursor.fetchall()]
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.post(
    "/{scheduler_id}/plans/{plan_id}",
    response_model=CadCaseStudyListItem,
    status_code=201,
)
def create_cad_case_study(scheduler_id: int, plan_id: int):
    try:
        with db_cursor() as cursor:
            plan = _load_approved_plan(cursor, scheduler_id, plan_id)
            cad_plan_id = None
            for _attempt in range(3):
                case_name = _next_case_name(cursor, plan["scheduler_detail_id"])
                try:
                    cursor.execute(
                        """
                        INSERT INTO cad_case_studies (
                            scheduler_detail_id, source_plan_id, case_name, work_id, status
                        )
                        VALUES (%s, %s, %s, %s, 'Pending')
                        """,
                        (
                            plan["scheduler_detail_id"],
                            plan["plan_id"],
                            case_name,
                            plan["work_id"],
                        ),
                    )
                    cad_plan_id = cursor.lastrowid
                    break
                except mariadb.IntegrityError:
                    continue
            else:
                raise HTTPException(
                    status_code=409,
                    detail="Could not assign a unique case study name",
                )

            cursor.execute(
                _created_cases_sql() + " AND cad.plan_id = %s",
                (cad_plan_id,),
            )
            created = cursor.fetchone()
            if not created:
                raise HTTPException(status_code=500, detail="Case study was not created")
            return _row_to_list_item(created)
    except HTTPException:
        raise
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.delete("/{scheduler_id}/cases/{cad_plan_id}", status_code=204)
def delete_created_cad_case(scheduler_id: int, cad_plan_id: int):
    try:
        with db_cursor() as cursor:
            cursor.execute(
                """
                SELECT cad.plan_id
                FROM cad_case_studies cad
                JOIN schedulers sch
                  ON sch.scheduler_id = cad.scheduler_detail_id
                WHERE cad.plan_id = %s
                  AND sch.scheduler_id = %s
                  AND cad.case_name IS NOT NULL
                """,
                (cad_plan_id, scheduler_id),
            )
            if not cursor.fetchone():
                raise HTTPException(status_code=404, detail="Case study not found")
            cursor.execute(
                "DELETE FROM cad_case_studies WHERE plan_id = %s",
                (cad_plan_id,),
            )
    except HTTPException:
        raise
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.get(
    "/{scheduler_id}/details/{detail_id}",
    response_model=CadCaseStudyPlanOut,
)
def get_cad_case_study(scheduler_id: int, detail_id: int):
    try:
        with db_cursor() as cursor:
            _load_approved_detail(cursor, scheduler_id, detail_id)
            saved = _fetch_plan(cursor, scheduler_id, detail_id)
            if not saved:
                raise HTTPException(status_code=404, detail="Case study plan not found")
            return _row_to_plan(saved, _load_files(cursor, detail_id))
    except HTTPException:
        raise
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.put(
    "/{scheduler_id}/details/{detail_id}",
    response_model=CadCaseStudyPlanOut,
)
def save_cad_case_study(scheduler_id: int, detail_id: int, payload: CadCaseStudyPlanIn):
    try:
        with db_cursor() as cursor:
            context = _load_approved_detail(cursor, scheduler_id, detail_id)
            _ensure_work(cursor, payload.work_id)
            files = _require_media(cursor, detail_id)
            values = (
                payload.work_id,
                payload.number_of_phases,
                payload.upper_stages,
                payload.lower_stages,
                payload.duration_months,
                payload.amount,
                _clean(payload.treatment_plan),
            )
            existing = _fetch_plan(cursor, scheduler_id, detail_id)
            if existing:
                cursor.execute(
                    """
                    UPDATE cad_case_studies
                    SET work_id = %s, number_of_phases = %s, upper_stages = %s,
                        lower_stages = %s, duration_months = %s, amount = %s,
                        treatment_plan = %s
                    WHERE scheduler_detail_id = %s
                    """,
                    (*values, detail_id),
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO cad_case_studies (
                        scheduler_detail_id, work_id, number_of_phases, upper_stages,
                        lower_stages, duration_months, amount, treatment_plan, status
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Pending')
                    """,
                    (detail_id, *values),
                )
            saved = _fetch_plan(cursor, scheduler_id, detail_id)
            if not saved:
                saved = {
                    **context,
                    "plan_id": cursor.lastrowid,
                    "number_of_phases": payload.number_of_phases,
                    "upper_stages": payload.upper_stages,
                    "lower_stages": payload.lower_stages,
                    "duration_months": payload.duration_months,
                    "amount": payload.amount,
                    "treatment_plan": _clean(payload.treatment_plan),
                    "status": "Pending",
                    "created_at": None,
                    "updated_at": None,
                }
            return _row_to_plan(saved, files)
    except HTTPException:
        raise
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.get(
    "/{scheduler_id}/details/{detail_id}/files",
    response_model=dict[str, list[CadCaseFileOut]],
)
def list_cad_case_files(scheduler_id: int, detail_id: int):
    try:
        with db_cursor() as cursor:
            _load_approved_detail(cursor, scheduler_id, detail_id)
            return _load_files(cursor, detail_id)
    except HTTPException:
        raise
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.post(
    "/{scheduler_id}/details/{detail_id}/files",
    response_model=list[CadCaseFileOut],
)
async def upload_cad_case_files(
    scheduler_id: int,
    detail_id: int,
    kind: CadCaseFileKind,
    files: list[UploadFile] = File(...),
):
    saved_paths: list[str] = []
    try:
        with db_cursor() as cursor:
            _load_approved_detail(cursor, scheduler_id, detail_id)
            stored: list[CadCaseFileOut] = []
            for upload in files:
                file_path, original_name, content_type = await _store_upload(kind, upload)
                saved_paths.append(file_path)
                cursor.execute(
                    """
                    INSERT INTO cad_case_study_files (
                        scheduler_detail_id, file_kind, file_path, original_name, content_type
                    )
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (detail_id, kind.value, file_path, original_name, content_type),
                )
                stored.append(
                    CadCaseFileOut(
                        file_id=cursor.lastrowid,
                        scheduler_detail_id=detail_id,
                        file_kind=kind,
                        file_path=file_path,
                        original_name=original_name,
                        content_type=content_type,
                    )
                )
            return stored
    except HTTPException:
        for path in saved_paths:
            _delete_upload(path)
        raise
    except mariadb.Error as error:
        for path in saved_paths:
            _delete_upload(path)
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error


@router.delete(
    "/{scheduler_id}/details/{detail_id}/files/{file_id}",
    status_code=204,
)
def delete_cad_case_file(scheduler_id: int, detail_id: int, file_id: int):
    try:
        with db_cursor() as cursor:
            _load_approved_detail(cursor, scheduler_id, detail_id)
            cursor.execute(
                """
                SELECT file_id, file_path
                FROM cad_case_study_files
                WHERE file_id = %s AND scheduler_detail_id = %s
                """,
                (file_id, detail_id),
            )
            row = cursor.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="File not found")
            cursor.execute(
                "DELETE FROM cad_case_study_files WHERE file_id = %s",
                (file_id,),
            )
            _delete_upload(row.get("file_path"))
    except HTTPException:
        raise
    except mariadb.Error as error:
        raise HTTPException(status_code=503, detail=f"Database error: {error}") from error

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.core.exceptions import AppException
from app.models.user import User
from app.services import export_service

router = APIRouter(prefix="/export", tags=["Data Export"])


def _attachment_headers(filename: str) -> dict[str, str]:
    return {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    }


@router.get(
    "/json",
    summary="Export all user-owned data in versioned JSON format",
)
def export_json(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    spool, filename = export_service.build_json_export_spool(db, user=current_user)
    return StreamingResponse(
        export_service.iter_spooled_file(spool),
        media_type="application/json; charset=utf-8",
        headers=_attachment_headers(filename),
    )


@router.get(
    "/csv",
    summary="Export a single module or collection as a sanitized CSV file",
)
def export_csv(
    module: str = Query(..., min_length=1, max_length=64),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    spool, filename = export_service.build_csv_export_spool(
        db, user=current_user, module_name=module.strip()
    )
    return StreamingResponse(
        export_service.iter_spooled_file(spool),
        media_type="text/csv; charset=utf-8",
        headers=_attachment_headers(filename),
    )


@router.get(
    "/bundle",
    summary="Export all CSV files and manifest.json as a ZIP archive",
)
def export_bundle(
    format_param: str = Query(default="zip", alias="format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    if format_param.strip().lower() != "zip":
        raise AppException(
            code="UNSUPPORTED_EXPORT_FORMAT",
            message="Only format=zip is supported for bundle exports.",
            status_code=422,
        )
    spool, filename = export_service.build_zip_bundle_spool(db, user=current_user)
    return StreamingResponse(
        export_service.iter_spooled_file(spool),
        media_type="application/zip",
        headers=_attachment_headers(filename),
    )

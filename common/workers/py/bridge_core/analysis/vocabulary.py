"""The names, libraries and calls that the Python analysis recognises, as tables: Python's and
IPython's own names, the methods that change their object, the calls that draw charts, make data
frames, read and write files and read the environment, argparse's arguments, ipywidgets' widgets
and the calls that make dates."""
import builtins
import re

IPYTHON_NAMES = {"display", "get_ipython", "In", "Out", "exit", "quit", "help", "copyright", "credits", "license"}
MODULE_NAMES = {"__name__", "__doc__", "__file__", "__builtins__", "__spec__", "__loader__", "__package__"}
BUILTINS = set(dir(builtins)) | IPYTHON_NAMES | MODULE_NAMES
# IPython's history of results and inputs: _, __, _3, _i, _i3, _ih, _oh, _dh
HISTORY = re.compile(r"^(_{1,3}|_\d+|_i{1,3}|_i\d+|_ih|_oh|_dh)$")
UPPER_CASE = re.compile(r"^[A-Z][A-Z0-9_]*$")
URL = re.compile(r"^https?://\S+$")
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_DATETIME = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$")

# Methods that change their object in place, even as a cell's last expression
MUTATORS = {
    "append", "extend", "insert", "remove", "pop", "clear", "update", "sort", "reverse", "add", "discard",
    "setdefault", "popitem", "fill",
}
SHOW_METHODS = {"show", "display"}
# Methods that change nothing, even as a statement whose result is dropped
PURE_METHODS = {"info", "head", "tail", "describe", "sample", "copy", "summary", "to_string"}

# Charts: the chart each plotting call draws. Calls on an object are matplotlib's axes and pandas'
# DataFrame and Series methods, the others are the modules' functions.
CHART_METHODS = {
    "plot": "line", "semilogx": "line", "semilogy": "line", "loglog": "line", "errorbar": "line",
    "bar": "bar", "barh": "bar", "scatter": "scatter", "hist": "histogram", "hist2d": "heatmap",
    "boxplot": "box", "violinplot": "box", "pie": "pie", "imshow": "heatmap", "matshow": "heatmap",
    "pcolormesh": "heatmap", "pcolor": "heatmap", "contourf": "heatmap", "hexbin": "heatmap",
    "fill_between": "area", "fill_betweenx": "area", "stackplot": "area",
}
PANDAS_KINDS = {
    "line": "line", "bar": "bar", "barh": "bar", "hist": "histogram", "box": "box", "kde": "histogram",
    "density": "histogram", "area": "area", "pie": "pie", "scatter": "scatter", "hexbin": "heatmap",
}
PYPLOT = {**CHART_METHODS, "step": "line", "contour": "other", "stem": "other", "polar": "other", "quiver": "other", "streamplot": "other"}
SEABORN = {
    "lineplot": "line", "pointplot": "line", "ecdfplot": "line", "scatterplot": "scatter", "regplot": "scatter",
    "lmplot": "scatter", "residplot": "scatter", "stripplot": "scatter", "swarmplot": "scatter",
    "barplot": "bar", "countplot": "bar", "histplot": "histogram", "distplot": "histogram", "kdeplot": "histogram",
    "boxplot": "box", "boxenplot": "box", "violinplot": "box", "heatmap": "heatmap", "clustermap": "heatmap",
    "pairplot": "other", "jointplot": "other", "rugplot": "other",
    # Figure-level functions, by their kind argument, and its default first
    "relplot": {None: "scatter", "scatter": "scatter", "line": "line"},
    "displot": {None: "histogram", "hist": "histogram", "kde": "histogram", "ecdf": "line"},
    "catplot": {
        None: "scatter", "strip": "scatter", "swarm": "scatter", "box": "box", "boxen": "box", "violin": "box",
        "bar": "bar", "count": "bar", "point": "line",
    },
}
PLOTLY_EXPRESS = {
    "line": "line", "line_polar": "line", "line_geo": "line", "line_mapbox": "line", "ecdf": "line",
    "scatter": "scatter", "scatter_geo": "scatter", "scatter_mapbox": "scatter", "scatter_3d": "scatter",
    "scatter_matrix": "scatter", "scatter_polar": "scatter", "strip": "scatter", "bar": "bar", "bar_polar": "bar",
    "histogram": "histogram", "box": "box", "violin": "box", "density_heatmap": "heatmap", "imshow": "heatmap",
    "pie": "pie", "area": "area", "density_contour": "other", "sunburst": "other", "treemap": "other",
    "funnel": "other", "timeline": "other", "choropleth": "other", "parallel_coordinates": "other",
}
PLOTLY_TRACES = {
    "Scatter": None, "Scattergl": None, "Bar": "bar", "Histogram": "histogram", "Box": "box", "Violin": "box",
    "Heatmap": "heatmap", "Pie": "pie",
}
PLOTLY_FIGURES = {"Figure", "FigureWidget", "Layout", "Frame"}
CHART_MODULES = {
    "matplotlib.pyplot": PYPLOT, "pylab": PYPLOT, "seaborn": SEABORN, "plotly.express": PLOTLY_EXPRESS,
}
PLOTTING = ("matplotlib", "pylab", "seaborn", "plotly")
FIGURE_FUNCTIONS = {
    "matplotlib.pyplot.subplots", "matplotlib.pyplot.figure", "matplotlib.pyplot.gca", "matplotlib.pyplot.gcf",
    "matplotlib.pyplot.subplot", "matplotlib.pyplot.subplot_mosaic", "plotly.graph_objects.Figure",
    "plotly.graph_objs.Figure", "plotly.graph_objects.FigureWidget", "plotly.subplots.make_subplots",
    "seaborn.FacetGrid", "seaborn.PairGrid", "seaborn.JointGrid",
}

FRAME_FUNCTIONS = {
    "pandas.DataFrame", "pandas.Series", "pandas.concat", "pandas.merge", "pandas.merge_asof", "pandas.pivot_table",
    "pandas.crosstab", "pandas.get_dummies", "pandas.json_normalize", "pandas.melt", "seaborn.load_dataset",
}
# A Series' reductions give a value, and so do a frame's, unless it was grouped first
REDUCERS = {
    "sum", "mean", "median", "min", "max", "std", "var", "count", "nunique", "prod", "quantile", "idxmax",
    "idxmin", "any", "all", "first", "last", "sem", "skew", "kurt", "mode", "size", "agg", "aggregate",
}
GROUPERS = {"groupby", "resample", "rolling", "expanding", "ewm"}
VALUE_METHODS = {"item", "tolist", "info", "memory_usage", "equals", "keys", "items", "nlargest_value"}
# Indexers whose selection is a frame or series; .at and .iat select one value
FRAME_INDEXERS = {"loc", "iloc"}
VALUE_ATTRIBUTES = {"shape", "size", "ndim", "columns", "index", "dtypes", "values", "empty", "name", "dtype"}

READER_FUNCTIONS = {
    "pathlib.Path", "pathlib.PurePath", "numpy.load", "numpy.loadtxt", "numpy.genfromtxt", "pandas.ExcelFile",
    "xarray.open_dataset", "openpyxl.load_workbook", "io.open",
}
WRITER_METHODS = {
    "to_csv", "to_excel", "to_parquet", "to_json", "to_pickle", "to_feather", "to_hdf", "to_html", "to_latex",
    "to_markdown", "to_stata", "to_xml", "to_orc", "to_netcdf", "savefig", "write_image", "write_html",
    "write_json", "write_csv", "write_parquet",
}
WRITER_FUNCTIONS = {
    "numpy.save", "numpy.savetxt", "numpy.savez", "numpy.savez_compressed", "matplotlib.pyplot.savefig",
    "plotly.io.write_image", "plotly.io.write_html",
}
PATH_KEYWORDS = {
    "filepath_or_buffer", "path", "io", "path_or_buf", "file", "fname", "filename", "source", "uri",
    "filepath", "excel_writer", "buf",
}
ENV_FUNCTIONS = {"os.getenv", "os.environ.get", "os.environ.setdefault"}

# Command-line arguments: the input each type or conversion makes, and argparse's actions that take
# no value, with their defaults
ARGUMENT_TYPES = {
    "int": "integer", "float": "number", "str": "text", "pathlib.Path": "file", "argparse.FileType": "file",
    "open": "file", "datetime.date.fromisoformat": "date", "datetime.datetime.fromisoformat": "date",
    "pandas.Timestamp": "date", "pandas.to_datetime": "date",
}
FLAG_ACTIONS = {"store_true": False, "store_false": True}
ARGUMENT_OPTIONS = ("help", "choices", "required", "nargs", "action", "metavar", "const")

WIDGET_MODULES = {"ipywidgets", "ipywidgets.widgets"}
WIDGET_INPUTS = {
    "IntSlider": "integer", "IntText": "integer", "BoundedIntText": "integer", "Play": "integer",
    "FloatSlider": "number", "FloatLogSlider": "number", "FloatText": "number", "BoundedFloatText": "number",
    "IntRangeSlider": None, "FloatRangeSlider": None, "SelectionRangeSlider": None,
    "Text": "text", "Textarea": "text", "Combobox": "text", "Password": "text", "ColorPicker": "text",
    "Checkbox": "boolean", "ToggleButton": "boolean",
    "Dropdown": "choice", "RadioButtons": "choice", "Select": "choice", "ToggleButtons": "choice",
    "SelectionSlider": "choice", "SelectMultiple": "multi-choice",
    "DatePicker": "date", "DatetimePicker": "date", "NaiveDatetimePicker": "date", "FileUpload": "file",
}
INTERACT = {"interact", "interact_manual", "interactive"}

DATE_CALLS = {"datetime.date": "date", "datetime.datetime": "datetime"}
DATE_PARSERS = {"pandas.Timestamp", "pandas.to_datetime", "numpy.datetime64"}
